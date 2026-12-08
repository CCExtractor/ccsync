package tw

import (
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

// DeleteTaskInTaskwarrior deletes a task using the default commander.
// For testing, use DeleteTaskInTaskwarriorWithCommander.
func DeleteTaskInTaskwarrior(email, encryptionSecret, uuid, taskuuid string) error {
	return DeleteTaskInTaskwarriorWithCommander(context.Background(), DefaultCommander, email, encryptionSecret, uuid, taskuuid)
}

// DeleteTaskInTaskwarriorWithCommander deletes a task using the provided commander.
func DeleteTaskInTaskwarriorWithCommander(ctx context.Context, cmdr Commander, email, encryptionSecret, uuid, taskuuid string) error {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.DeleteTask(ctx, uuid, email, encryptionSecret, taskuuid)
}
