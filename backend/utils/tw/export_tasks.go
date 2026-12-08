package tw

import (
	"ccsync_backend/models"
	"context"
)

func ExportTasks(tempDir string) ([]models.Task, error) {
	return ExportTasksWithCommander(context.Background(), DefaultCommander, tempDir)
}

func ExportTasksWithCommander(ctx context.Context, cmdr Commander, tempDir string) ([]models.Task, error) {
	executor := NewTaskExecutor(cmdr, tempDir)
	return executor.ExportTasks(ctx)
}
