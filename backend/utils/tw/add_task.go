package tw

import (
	"ccsync_backend/models"
	"ccsync_backend/utils"
	"context"
	"fmt"
	"os"
)

func AddTaskToTaskwarrior(req models.AddTaskRequestBody, dueDate string) error {
	return AddTaskToTaskwarriorWithCommander(context.Background(), DefaultCommander, req, dueDate)
}

func AddTaskToTaskwarriorWithCommander(ctx context.Context, cmdr Commander, req models.AddTaskRequestBody, dueDate string) error {
	tempDir, err := os.MkdirTemp("", utils.SafeTempDirPrefix("taskwarrior-", req.Email))
	if err != nil {
		return fmt.Errorf("failed to create temporary directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.AddTask(ctx, req, dueDate)
}
