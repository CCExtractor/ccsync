package tw

import (
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

// CompleteTaskInTaskwarrior completes a task using the default commander.
// For testing, use CompleteTaskInTaskwarriorWithCommander.
func CompleteTaskInTaskwarrior(email, encryptionSecret, uuid, taskuuid string) error {
	return CompleteTaskInTaskwarriorWithCommander(context.Background(), DefaultCommander, email, encryptionSecret, uuid, taskuuid)
}

// CompleteTaskInTaskwarriorWithCommander completes a task using the provided commander.
func CompleteTaskInTaskwarriorWithCommander(ctx context.Context, cmdr Commander, email, encryptionSecret, uuid, taskuuid string) error {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.CompleteTask(ctx, email, encryptionSecret, uuid, taskuuid)
}
