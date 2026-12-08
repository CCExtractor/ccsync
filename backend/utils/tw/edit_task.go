package tw

import (
	"ccsync_backend/models"
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

func EditTaskInTaskwarrior(
	uuid, taskUUID, email, encryptionSecret, description, project, start, entry, wait, end, due, recur string,
	tags, depends []string,
	annotations []models.Annotation,
) error {
	return EditTaskInTaskwarriorWithCommander(context.Background(), DefaultCommander,
		uuid, taskUUID, email, encryptionSecret, description, project, start, entry, wait, end, due, recur,
		tags, depends, annotations)
}

func EditTaskInTaskwarriorWithCommander(
	ctx context.Context,
	cmdr Commander,
	uuid, taskUUID, email, encryptionSecret, description, project, start, entry, wait, end, due, recur string,
	tags, depends []string,
	annotations []models.Annotation,
) error {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", email))
	if err != nil {
		return fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.EditTask(ctx, uuid, taskUUID, email, encryptionSecret, description, project, start, entry, wait, end, due, recur, tags, depends, annotations)
}
