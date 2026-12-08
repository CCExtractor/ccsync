package tw

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"ccsync_backend/models"
	"ccsync_backend/utils"
)

type TaskExecutor struct {
	cmdr Commander
	dir  string
}

func NewTaskExecutor(cmdr Commander, tempDir string) *TaskExecutor {
	return &TaskExecutor{cmdr: cmdr, dir: tempDir}
}

func (e *TaskExecutor) taskEnv() []string {
	env := os.Environ()
	filtered := make([]string, 0, len(env)+2)
	for _, e := range env {
		if strings.HasPrefix(e, "TASKDATA=") || strings.HasPrefix(e, "TASKRC=") {
			continue
		}
		filtered = append(filtered, e)
	}
	filtered = append(filtered,
		"TASKDATA="+e.dir,
		"TASKRC="+filepath.Join(e.dir, "taskrc"),
	)
	return filtered
}

func (e *TaskExecutor) run(ctx context.Context, args ...string) error {
	fullArgs := append([]string{"task"}, args...)
	output, err := e.cmdr.Run(ctx, fullArgs...)
	if err != nil {
		return fmt.Errorf("task %s failed: %v\noutput: %s", strings.Join(args, " "), err, output)
	}
	return nil
}

func (e *TaskExecutor) runOutput(ctx context.Context, args ...string) ([]byte, error) {
	fullArgs := append([]string{"task"}, args...)
	return e.cmdr.Run(ctx, fullArgs...)
}

func (e *TaskExecutor) SetConfig(ctx context.Context, encryptionSecret, origin, UUID string) error {
	configCmds := [][]string{
		{"config", "sync.encryption_secret", encryptionSecret, "rc.confirmation=off"},
		{"config", "sync.server.origin", origin, "rc.confirmation=off"},
		{"config", "sync.server.client_id", UUID, "rc.confirmation=off"},
	}

	for _, args := range configCmds {
		if err := e.run(ctx, args...); err != nil {
			return fmt.Errorf("error setting Taskwarrior config: %v", err)
		}
	}
	return nil
}

func (e *TaskExecutor) Sync(ctx context.Context) error {
	return e.run(ctx, "sync")
}

func (e *TaskExecutor) Export(ctx context.Context) ([]models.Task, error) {
	output, err := e.runOutput(ctx, "export")
	if err != nil {
		return nil, fmt.Errorf("error executing Taskwarrior export: %v", err)
	}

	var tasks []models.Task
	if err := json.Unmarshal(output, &tasks); err != nil {
		return nil, fmt.Errorf("error parsing tasks: %v", err)
	}
	return tasks, nil
}

func (e *TaskExecutor) AddTask(ctx context.Context, req models.AddTaskRequestBody, dueDate string) error {
	if err := e.SetConfig(ctx, req.EncryptionSecret, os.Getenv("CONTAINER_ORIGIN"), req.UUID); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	cmdArgs := []string{"add", req.Description}
	if req.Project != "" {
		cmdArgs = append(cmdArgs, "project:"+req.Project)
	}
	if req.Priority != "" {
		cmdArgs = append(cmdArgs, "priority:"+req.Priority)
	}
	if dueDate != "" {
		cmdArgs = append(cmdArgs, "due:"+dueDate)
	}
	if req.Start != "" {
		start, err := utils.ConvertISOToTaskwarriorFormat(req.Start)
		if err != nil {
			return fmt.Errorf("unexpected date format error: %v", err)
		}
		cmdArgs = append(cmdArgs, "start:"+start)
	}
	if len(req.Depends) > 0 {
		dependsStr := strings.Join(req.Depends, ",")
		cmdArgs = append(cmdArgs, "depends:"+dependsStr)
	}
	if req.EntryDate != "" {
		entry, err := utils.ConvertISOToTaskwarriorFormat(req.EntryDate)
		if err != nil {
			return fmt.Errorf("unexpected date format error: %v", err)
		}
		cmdArgs = append(cmdArgs, "entry:"+entry)
	}
	if req.WaitDate != "" {
		wait, err := utils.ConvertISOToTaskwarriorFormat(req.WaitDate)
		if err != nil {
			return fmt.Errorf("unexpected date format error: %v", err)
		}
		cmdArgs = append(cmdArgs, "wait:"+wait)
	}
	if req.Recur != "" && dueDate != "" {
		cmdArgs = append(cmdArgs, "recur:"+req.Recur)
	}
	if len(req.Tags) > 0 {
		for _, tag := range req.Tags {
			if tag != "" {
				cleanTag := strings.ReplaceAll(tag, " ", "_")
				cmdArgs = append(cmdArgs, "+"+cleanTag)
			}
		}
	}

	if err := e.run(ctx, cmdArgs...); err != nil {
		return fmt.Errorf("failed to add task: %v", err)
	}

	var taskID string
	if req.End != "" || len(req.Annotations) > 0 {
		output, err := e.runOutput(ctx, "+LATEST", "_ids")
		if err != nil {
			return fmt.Errorf("failed to get latest task Id: %v", err)
		}
		taskID = strings.TrimSpace(string(output))
	}

	if req.End != "" {
		end, err := utils.ConvertISOToTaskwarriorFormat(req.End)
		if err != nil {
			return fmt.Errorf("unexpected end date format error: %v", err)
		}
		doneArgs := []string{"rc.confirmation=off", taskID, "done", "end:" + end}
		if err := e.run(ctx, doneArgs...); err != nil {
			return fmt.Errorf("failed to complete task with end date: %v", err)
		}
	}

	if len(req.Annotations) > 0 {
		for _, annotation := range req.Annotations {
			if annotation.Description != "" {
				annotateArgs := []string{"rc.confirmation=off", taskID, "annotate", annotation.Description}
				if err := e.run(ctx, annotateArgs...); err != nil {
					return fmt.Errorf("failed to add annotation to task %s: %v", taskID, err)
				}
			}
		}
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) EditTask(ctx context.Context, uuid, taskUUID, email, encryptionSecret, description, project, start, entry, wait, end, due, recur string, tags, depends []string, annotations []models.Annotation) error {
	if err := e.SetConfig(ctx, encryptionSecret, os.Getenv("CONTAINER_ORIGIN"), uuid); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	modifyArgs := []string{taskUUID, "modify"}

	if description != "" {
		modifyArgs = append(modifyArgs, description)
	}

	if project != "" {
		modifyArgs = append(modifyArgs, "project:"+project)
	}

	if wait != "" {
		formattedWait := wait
		if !strings.Contains(wait, "T") {
			formattedWait = wait + "T00:00:00"
		}
		modifyArgs = append(modifyArgs, "wait:"+formattedWait)
	}

	if start != "" {
		modifyArgs = append(modifyArgs, "start:"+start)
	}

	if entry != "" {
		modifyArgs = append(modifyArgs, "entry:"+entry)
	}

	if end != "" {
		modifyArgs = append(modifyArgs, "end:"+end)
	}

	dependsStr := strings.Join(depends, ",")
	modifyArgs = append(modifyArgs, "depends:"+dependsStr)

	if due != "" {
		formattedDue := due
		if !strings.Contains(due, "T") {
			formattedDue = due + "T00:00:00"
		}
		modifyArgs = append(modifyArgs, "due:"+formattedDue)
	}

	if recur != "" {
		modifyArgs = append(modifyArgs, "recur:"+recur)
	}

	for _, tag := range tags {
		if strings.HasPrefix(tag, "+") {
			modifyArgs = append(modifyArgs, tag)
		} else if strings.HasPrefix(tag, "-") {
			modifyArgs = append(modifyArgs, tag)
		} else {
			modifyArgs = append(modifyArgs, "+"+tag)
		}
	}

	if err := e.run(ctx, modifyArgs...); err != nil {
		return fmt.Errorf("failed to edit task: %v", err)
	}

	if len(annotations) > 0 {
		output, err := e.runOutput(ctx, taskUUID, "export")
		if err == nil {
			var tasks []map[string]interface{}
			if err := json.Unmarshal(output, &tasks); err == nil && len(tasks) > 0 {
				if existingAnnotations, ok := tasks[0]["annotations"].([]interface{}); ok {
					for _, ann := range existingAnnotations {
						if annMap, ok := ann.(map[string]interface{}); ok {
							if desc, ok := annMap["description"].(string); ok {
								_ = e.run(ctx, taskUUID, "denotate", desc)
							}
						}
					}
				}
			}
		}

		for _, annotation := range annotations {
			if annotation.Description != "" {
				if err := e.run(ctx, taskUUID, "annotate", annotation.Description); err != nil {
					return fmt.Errorf("failed to add annotation %s: %v", annotation.Description, err)
				}
			}
		}
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) CompleteTask(ctx context.Context, email, encryptionSecret, uuid, taskUUID string) error {
	if err := e.SetConfig(ctx, encryptionSecret, os.Getenv("CONTAINER_ORIGIN"), uuid); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	if err := e.run(ctx, taskUUID, "done", "rc.confirmation=off"); err != nil {
		return fmt.Errorf("failed to mark task as done: %v", err)
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) ModifyTask(ctx context.Context, uuid, description, project, priority, status, due, email, encryptionSecret, taskID string, tags []string, depends []string) error {
	if err := e.SetConfig(ctx, encryptionSecret, os.Getenv("CONTAINER_ORIGIN"), uuid); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	escapedDescription := fmt.Sprintf(`description:"%s"`, strings.ReplaceAll(description, `"`, `\"`))
	if err := e.run(ctx, taskID, "modify", escapedDescription); err != nil {
		return fmt.Errorf("failed to edit task: %v", err)
	}

	escapedProject := fmt.Sprintf(`project:%s`, strings.ReplaceAll(project, `"`, `\"`))
	if err := e.run(ctx, taskID, "modify", escapedProject); err != nil {
		return fmt.Errorf("failed to edit task project: %v", err)
	}

	escapedPriority := fmt.Sprintf(`priority:%s`, strings.ReplaceAll(priority, `"`, `\"`))
	if err := e.run(ctx, taskID, "modify", escapedPriority); err != nil {
		return fmt.Errorf("failed to edit task priority: %v", err)
	}

	escapedDue := fmt.Sprintf(`due:%s`, strings.ReplaceAll(due, `"`, `\"`))
	if err := e.run(ctx, taskID, "modify", escapedDue); err != nil {
		return fmt.Errorf("failed to edit task due: %v", err)
	}

	if err := e.run(ctx, taskID, "modify", "depends:"); err != nil {
		return fmt.Errorf("failed to clear dependencies: %v", err)
	}
	if len(depends) > 0 {
		dependsStr := strings.Join(depends, ",")
		if err := e.run(ctx, taskID, "modify", "depends:"+dependsStr); err != nil {
			return fmt.Errorf("failed to set dependencies %s: %v", dependsStr, err)
		}
	}

	if status == "completed" {
		_ = e.run(ctx, taskID, "done", "rc.confirmation=off")
	} else if status == "deleted" {
		_ = e.run(ctx, taskID, "delete", "rc.confirmation=off")
	}

	if len(tags) > 0 {
		for _, tag := range tags {
			if strings.HasPrefix(tag, "+") {
				tagValue := strings.TrimPrefix(tag, "+")
				if err := e.run(ctx, taskID, "modify", "+"+tagValue); err != nil {
					return fmt.Errorf("failed to add tag %s: %v", tagValue, err)
				}
			} else if strings.HasPrefix(tag, "-") {
				tagValue := strings.TrimPrefix(tag, "-")
				if err := e.run(ctx, taskID, "modify", "-"+tagValue); err != nil {
					return fmt.Errorf("failed to remove tag %s: %v", tagValue, err)
				}
			} else {
				if err := e.run(ctx, taskID, "modify", "+"+tag); err != nil {
					return fmt.Errorf("failed to add tag %s: %v", tag, err)
				}
			}
		}
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) DeleteTask(ctx context.Context, uuid, email, encryptionSecret, taskID string) error {
	if err := e.SetConfig(ctx, encryptionSecret, os.Getenv("CONTAINER_ORIGIN"), uuid); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	if err := e.run(ctx, taskID, "delete", "rc.confirmation=off"); err != nil {
		return fmt.Errorf("failed to delete task: %v", err)
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) DeleteTasks(ctx context.Context, uuid, email, encryptionSecret string, taskIDs []string) error {
	if err := e.SetConfig(ctx, encryptionSecret, os.Getenv("CONTAINER_ORIGIN"), uuid); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	for _, taskID := range taskIDs {
		if err := e.run(ctx, taskID, "delete", "rc.confirmation=off"); err != nil {
			return fmt.Errorf("failed to delete task %s: %v", taskID, err)
		}
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) CompleteTasks(ctx context.Context, uuid, email, encryptionSecret string, taskIDs []string) error {
	if err := e.SetConfig(ctx, encryptionSecret, os.Getenv("CONTAINER_ORIGIN"), uuid); err != nil {
		return err
	}
	if err := e.Sync(ctx); err != nil {
		return err
	}

	for _, taskID := range taskIDs {
		if err := e.run(ctx, taskID, "done", "rc.confirmation=off"); err != nil {
			return fmt.Errorf("failed to complete task %s: %v", taskID, err)
		}
	}

	return e.Sync(ctx)
}

func (e *TaskExecutor) ExportTasks(ctx context.Context) ([]models.Task, error) {
	return e.Export(ctx)
}

func FetchTasks(ctx context.Context, cmdr Commander, email, encryptionSecret, origin, UUID string) ([]models.Task, error) {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return nil, fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	if err := executor.SetConfig(ctx, encryptionSecret, origin, UUID); err != nil {
		return nil, err
	}
	if err := executor.Sync(ctx); err != nil {
		return nil, err
	}
	return executor.ExportTasks(ctx)
}
