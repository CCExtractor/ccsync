package tw

import (
	"ccsync_backend/models"
	"context"
	"testing"
)

func TestSetTaskwarriorConfigWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := SetTaskwarriorConfigWithCommander(context.Background(), fake, "./", "encryption_secret", "container_origin", "client_id")
	if err != nil {
		t.Errorf("SetTaskwarriorConfigWithCommander failed: %v", err)
	}
}

func TestSyncTaskwarriorWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := SyncTaskwarriorWithCommander(context.Background(), fake, "./")
	if err != nil {
		t.Errorf("SyncTaskwarriorWithCommander failed: %v", err)
	}
}

func TestAddTaskToTaskwarriorWithFake(t *testing.T) {
	fake := NewFakeCommander()
	req := models.AddTaskRequestBody{
		Email:            "email",
		EncryptionSecret: "encryption_secret",
		UUID:             "clientId",
		Description:      "description",
		Project:          "",
		Priority:         "H",
		Start:            "2025-03-01",
		EntryDate:        "2025-03-01",
		WaitDate:         "2025-03-01",
		End:              "2025-03-03",
		Recur:            "daily",
		Tags:             []string{},
		Annotations:      []models.Annotation{{Description: "note"}},
		Depends:          []string{},
	}
	err := AddTaskToTaskwarriorWithCommander(context.Background(), fake, req, "2025-03-03T10:30:00")
	if err != nil {
		t.Errorf("AddTaskToTaskwarriorWithCommander failed: %v", err)
	}
}

func TestAddTaskToTaskwarriorWithWaitDateWithFake(t *testing.T) {
	fake := NewFakeCommander()
	req := models.AddTaskRequestBody{
		Email:            "email",
		EncryptionSecret: "encryption_secret",
		UUID:             "clientId",
		Description:      "description",
		Project:          "project",
		Priority:         "H",
		Start:            "2025-03-04",
		EntryDate:        "2025-03-04",
		WaitDate:         "2025-03-04",
		End:              "2025-03-04",
		Recur:            "",
		Tags:             []string{},
		Annotations:      []models.Annotation{},
		Depends:          []string{},
	}
	err := AddTaskToTaskwarriorWithCommander(context.Background(), fake, req, "2025-03-03T14:00:00")
	if err != nil {
		t.Errorf("AddTaskToTaskwarriorWithCommander with wait date failed: %v", err)
	}
}

func TestAddTaskToTaskwarriorWithEntryDateWithFake(t *testing.T) {
	fake := NewFakeCommander()
	req := models.AddTaskRequestBody{
		Email:            "email",
		EncryptionSecret: "encryption_secret",
		UUID:             "clientId",
		Description:      "description",
		Project:          "project",
		Priority:         "H",
		Start:            "2025-03-04",
		EntryDate:        "2025-03-04",
		WaitDate:         "2025-03-04",
		End:              "2025-03-10",
		Recur:            "",
		Tags:             []string{},
		Annotations:      []models.Annotation{},
		Depends:          []string{},
	}
	err := AddTaskToTaskwarriorWithCommander(context.Background(), fake, req, "2025-03-05T16:30:00")
	if err != nil {
		t.Errorf("AddTaskToTaskwarriorWithCommander with entry date failed: %v", err)
	}
}

func TestCompleteTaskInTaskwarriorWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := CompleteTaskInTaskwarriorWithCommander(context.Background(), fake, "email", "encryptionSecret", "client_id", "taskuuid")
	if err != nil {
		t.Errorf("CompleteTaskInTaskwarriorWithCommander failed: %v", err)
	}
}

func TestAddTaskWithTagsWithFake(t *testing.T) {
	fake := NewFakeCommander()
	req := models.AddTaskRequestBody{
		Email:            "email",
		EncryptionSecret: "encryption_secret",
		UUID:             "clientId",
		Description:      "description",
		Project:          "",
		Priority:         "H",
		Start:            "2025-03-01",
		EntryDate:        "2025-03-01",
		WaitDate:         "2025-03-01",
		End:              "2025-03-03",
		Recur:            "daily",
		Tags:             []string{"work", "important"},
		Annotations:      []models.Annotation{{Description: "note"}},
		Depends:          []string{},
	}
	err := AddTaskToTaskwarriorWithCommander(context.Background(), fake, req, "2025-03-03T15:45:00")
	if err != nil {
		t.Errorf("AddTaskToTaskwarriorWithCommander with tags failed: %v", err)
	}
}

func TestAddTaskToTaskwarriorWithEntryDateAndTagsWithFake(t *testing.T) {
	fake := NewFakeCommander()
	req := models.AddTaskRequestBody{
		Email:            "email",
		EncryptionSecret: "encryption_secret",
		UUID:             "clientId",
		Description:      "description",
		Project:          "project",
		Priority:         "H",
		Start:            "2025-03-04",
		EntryDate:        "2025-03-04",
		WaitDate:         "2025-03-04",
		End:              "2025-03-10",
		Recur:            "",
		Tags:             []string{"work", "important"},
		Annotations:      []models.Annotation{},
		Depends:          []string{},
	}
	err := AddTaskToTaskwarriorWithCommander(context.Background(), fake, req, "2025-03-05T16:00:00")
	if err != nil {
		t.Errorf("AddTaskToTaskwarriorWithCommander with entry date and tags failed: %v", err)
	}
}

func TestAddTaskToTaskwarriorWithWaitDateWithTagsWithFake(t *testing.T) {
	fake := NewFakeCommander()
	req := models.AddTaskRequestBody{
		Email:            "email",
		EncryptionSecret: "encryption_secret",
		UUID:             "clientId",
		Description:      "description",
		Project:          "project",
		Priority:         "H",
		Start:            "2025-03-04",
		EntryDate:        "2025-03-04",
		WaitDate:         "2025-03-04",
		End:              "2025-03-04",
		Recur:            "",
		Tags:             []string{"work", "important"},
		Annotations:      []models.Annotation{},
		Depends:          []string{},
	}
	err := AddTaskToTaskwarriorWithCommander(context.Background(), fake, req, "2025-03-03T14:30:00")
	if err != nil {
		t.Errorf("AddTaskToTaskwarriorWithCommander with wait date and tags failed: %v", err)
	}
}

func TestEditTaskWithTagAdditionWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := EditTaskInTaskwarriorWithCommander(context.Background(), fake, "uuid", "taskuuid", "email", "encryptionSecret", "description", "project", "2025-11-29T18:30:00.000Z", "2025-11-29T18:30:00.000Z", "2025-11-29T18:30:00.000Z", "2025-11-30T18:30:00.000Z", "2025-12-01T18:30:00.000Z", "daily", []string{"+urgent", "+important"}, []string{}, []models.Annotation{})
	if err != nil {
		t.Errorf("EditTaskInTaskwarriorWithCommander with tag addition failed: %v", err)
	}
}

func TestEditTaskWithTagRemovalWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := EditTaskInTaskwarriorWithCommander(context.Background(), fake, "uuid", "taskuuid", "email", "encryptionSecret", "description", "project", "2025-11-29T18:30:00.000Z", "2025-11-29T18:30:00.000Z", "2025-11-29T18:30:00.000Z", "2025-11-30T18:30:00.000Z", "2025-12-01T18:30:00.000Z", "monthly", []string{"-work", "-lowpriority"}, []string{}, []models.Annotation{})
	if err != nil {
		t.Errorf("EditTaskInTaskwarriorWithCommander with tag removal failed: %v", err)
	}
}

func TestEditTaskWithMixedTagOperationsWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := EditTaskInTaskwarriorWithCommander(context.Background(), fake, "uuid", "taskuuid", "email", "encryptionSecret", "description", "project", "2025-11-29T18:30:00.000Z", "2025-11-29T18:30:00.000Z", "2025-11-29T18:30:00.000Z", "2025-11-30T18:30:00.000Z", "2025-12-01T18:30:00.000Z", "yearly", []string{"+urgent", "-work", "normal"}, []string{}, []models.Annotation{})
	if err != nil {
		t.Errorf("EditTaskInTaskwarriorWithCommander with mixed tag operations failed: %v", err)
	}
}

func TestModifyTaskWithTagsWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := ModifyTaskInTaskwarriorWithCommander(context.Background(), fake, "uuid", "description", "project", "H", "pending", "2025-03-03", "email", "encryptionSecret", "taskuuid", []string{"+urgent", "-work", "normal"}, []string{})
	if err != nil {
		t.Errorf("ModifyTaskInTaskwarriorWithCommander with tags failed: %v", err)
	}
}

func TestRemoveDependencyFromMultipleDependenciesWithFake(t *testing.T) {
	fake := NewFakeCommander()
	taskID := "taskuuid"
	email := "email"
	secret := "encryptionSecret"
	uuid := "uuid"
	initialDeps := []string{"uuid-1", "uuid-2", "uuid-3"}
	updatedDeps := []string{"uuid-1", "uuid-3"}

	err := ModifyTaskInTaskwarriorWithCommander(
		context.Background(), fake,
		uuid,
		"Test Task",
		"project",
		"H",
		"pending",
		"2025-03-03",
		email,
		secret,
		taskID,
		[]string{},
		initialDeps,
	)
	if err != nil {
		t.Fatalf("failed to set initial dependencies: %v", err)
	}

	err = ModifyTaskInTaskwarriorWithCommander(
		context.Background(), fake,
		uuid,
		"Test Task",
		"project",
		"H",
		"pending",
		"2025-03-03",
		email,
		secret,
		taskID,
		[]string{},
		updatedDeps,
	)
	if err != nil {
		t.Fatalf("failed to update dependencies: %v", err)
	}
}

func TestExportTasksWithFake(t *testing.T) {
	fake := NewFakeCommander()
	tasks, err := ExportTasksWithCommander(context.Background(), fake, "./")
	if err != nil {
		t.Errorf("ExportTasksWithCommander failed: %v", err)
	}
	if tasks == nil {
		t.Error("expected tasks, got nil")
	}
}

func TestFetchTasksWithFake(t *testing.T) {
	fake := NewFakeCommander()
	tasks, err := FetchTasksFromTaskwarriorWithCommander(context.Background(), fake, "email", "encryption_secret", "container_origin", "client_id")
	if err != nil {
		t.Errorf("FetchTasksFromTaskwarriorWithCommander failed: %v", err)
	}
	if tasks == nil {
		t.Error("expected tasks, got nil")
	}
}

func TestCompleteTasksWithFake(t *testing.T) {
	fake := NewFakeCommander()
	_, err := CompleteTasksInTaskwarriorWithCommander(context.Background(), fake, "email", "encryptionSecret", "uuid", []string{"task1", "task2"})
	if err != nil {
		t.Errorf("CompleteTasksInTaskwarriorWithCommander failed: %v", err)
	}
}

func TestDeleteTasksWithFake(t *testing.T) {
	fake := NewFakeCommander()
	_, err := DeleteTasksInTaskwarriorWithCommander(context.Background(), fake, "email", "encryptionSecret", "uuid", []string{"task1", "task2"})
	if err != nil {
		t.Errorf("DeleteTasksInTaskwarriorWithCommander failed: %v", err)
	}
}

func TestDeleteTaskWithFake(t *testing.T) {
	fake := NewFakeCommander()
	err := DeleteTaskInTaskwarriorWithCommander(context.Background(), fake, "email", "encryptionSecret", "uuid", "taskuuid")
	if err != nil {
		t.Errorf("DeleteTaskInTaskwarriorWithCommander failed: %v", err)
	}
}

func TestFakeCommanderCallLog(t *testing.T) {
	fake := NewFakeCommander()
	_ = SetTaskwarriorConfigWithCommander(context.Background(), fake, "./", "secret", "origin", "uuid")
	_ = SyncTaskwarriorWithCommander(context.Background(), fake, "./")

	if len(fake.CallLog) == 0 {
		t.Error("expected calls to be logged")
	}
}
