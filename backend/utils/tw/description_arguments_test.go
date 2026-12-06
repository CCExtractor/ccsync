package tw

import (
	"ccsync_backend/models"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func installTaskCommandStub(t *testing.T) string {
	t.Helper()

	binDir := t.TempDir()
	logPath := filepath.Join(t.TempDir(), "task-args.log")
	taskPath := filepath.Join(binDir, "task")
	script := "#!/bin/sh\nprintf '<%s>' \"$@\" >> \"$TASK_COMMAND_LOG\"\nprintf '\\n' >> \"$TASK_COMMAND_LOG\"\n"
	if err := os.WriteFile(taskPath, []byte(script), 0o755); err != nil {
		t.Fatalf("write task stub: %v", err)
	}

	t.Setenv("TASK_COMMAND_LOG", logPath)
	t.Setenv("PATH", binDir+string(os.PathListSeparator)+os.Getenv("PATH"))
	return logPath
}

func TestAddTaskDescriptionIsPassedAfterDelimiter(t *testing.T) {
	logPath := installTaskCommandStub(t)
	req := models.AddTaskRequestBody{
		Email:            "user@example.com",
		EncryptionSecret: "secret",
		UUID:             "client-id",
		Description:      "+urgent",
		Project:          "Work",
		Tags:             []string{"real"},
	}

	if err := AddTaskToTaskwarrior(req, ""); err != nil {
		t.Fatalf("add task: %v", err)
	}

	log, err := os.ReadFile(logPath)
	if err != nil {
		t.Fatalf("read task command log: %v", err)
	}
	if !strings.Contains(string(log), "<add><project:Work><+real><--><+urgent>") {
		t.Fatalf("task add command did not separate the description from attributes:\n%s", log)
	}
}

func TestEditTaskDescriptionIsPassedAfterDelimiter(t *testing.T) {
	logPath := installTaskCommandStub(t)

	if err := EditTaskInTaskwarrior(
		"client-id", "task-uuid", "user@example.com", "secret", "project:home",
		"", "", "", "", "", "", "", nil, nil, nil,
	); err != nil {
		t.Fatalf("edit task: %v", err)
	}

	log, err := os.ReadFile(logPath)
	if err != nil {
		t.Fatalf("read task command log: %v", err)
	}
	if !strings.Contains(string(log), "<task-uuid><modify><depends:><--><project:home>") {
		t.Fatalf("task modify command did not separate the description from attributes:\n%s", log)
	}
}
