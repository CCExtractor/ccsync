package tw

import (
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

// CompleteTasksInTaskwarrior completes multiple tasks using the default commander.
// For testing, use CompleteTasksInTaskwarriorWithCommander.
func CompleteTasksInTaskwarrior(email, encryptionSecret, uuid string, taskUUIDs []string) (map[string]string, error) {
	return CompleteTasksInTaskwarriorWithCommander(context.Background(), DefaultCommander, email, encryptionSecret, uuid, taskUUIDs)
}

// CompleteTasksInTaskwarriorWithCommander completes multiple tasks using the provided commander.
func CompleteTasksInTaskwarriorWithCommander(ctx context.Context, cmdr Commander, email, encryptionSecret, uuid string, taskUUIDs []string) (map[string]string, error) {
	failedTasks := make(map[string]string)

	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return nil, fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	if err := executor.CompleteTasks(ctx, uuid, email, encryptionSecret, taskUUIDs); err != nil {
		for _, taskUUID := range taskUUIDs {
			if _, ok := failedTasks[taskUUID]; !ok {
				failedTasks[taskUUID] = err.Error()
			}
		}
	}
	return failedTasks, nil
}
