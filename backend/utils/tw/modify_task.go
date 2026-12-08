package tw

import (
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

func ModifyTaskInTaskwarrior(uuid, description, project, priority, status, due, email, encryptionSecret, taskID string, tags []string, depends []string) error {
	return ModifyTaskInTaskwarriorWithCommander(context.Background(), DefaultCommander, uuid, description, project, priority, status, due, email, encryptionSecret, taskID, tags, depends)
}

func ModifyTaskInTaskwarriorWithCommander(ctx context.Context, cmdr Commander, uuid, description, project, priority, status, due, email, encryptionSecret, taskID string, tags []string, depends []string) error {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.ModifyTask(ctx, uuid, description, project, priority, status, due, email, encryptionSecret, taskID, tags, depends)
}
