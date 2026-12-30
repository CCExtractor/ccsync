package utils

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
)

func Test_GenerateUUID(t *testing.T) {
	email := "test@example.com"
	id := "12345"
	expectedUUID := uuid.NewMD5(uuid.NameSpaceOID, []byte(email+id)).String()

	uuidStr := GenerateUUID(email, id)
	assert.Equal(t, expectedUUID, uuidStr)
}

func Test_GenerateEncryptionSecret(t *testing.T) {
	uuidStr := "uuid-test"
	email := "test@example.com"
	id := "12345"
	hash := sha256.New()
	hash.Write([]byte(uuidStr + email + id))
	expectedSecret := hex.EncodeToString(hash.Sum(nil))

	encryptionSecret := GenerateEncryptionSecret(uuidStr, email, id)
	assert.Equal(t, expectedSecret, encryptionSecret)
}

func Test_ExecCommandInDir(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "testdir")
	if err != nil {
		t.Fatalf("Failed to create temp directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	tempFile := tempDir + "/testfile"
	if err := os.WriteFile(tempFile, []byte("hello"), 0644); err != nil {
		t.Fatalf("Failed to create temp file: %v", err)
	}

	command := "ls"
	args := []string{"-l"}

	if err := ExecCommandInDir(tempDir, command, args...); err != nil {
		t.Errorf("ExecCommandInDir failed: %v", err)
	}
}

func Test_ExecCommand(t *testing.T) {
	command := "echo"
	args := []string{"hello world"}

	if err := ExecCommand(command, args...); err != nil {
		t.Errorf("ExecCommand failed: %v", err)
	}
}

func Test_ExecCommandForOutputInDir(t *testing.T) {
	tempDir, err := os.MkdirTemp("", "testdir")
	if err != nil {
		t.Fatalf("Failed to create temp directory: %v", err)
	}
	defer os.RemoveAll(tempDir)

	tempFile := tempDir + "/testfile"
	if err := os.WriteFile(tempFile, []byte("hello"), 0644); err != nil {
		t.Fatalf("Failed to create temp file: %v", err)
	}

	command := "ls"
	args := []string{"-1"}

	output, err := ExecCommandForOutputInDir(tempDir, command, args...)
	if err != nil {
		t.Errorf("ExecCommandForOutputInDir failed: %v", err)
	}

	if string(output) == "" {
		t.Errorf("Expected output but got empty result")
	}
}

func Test_TaskwarriorEnv(t *testing.T) {
	t.Setenv("TASKDATA", "/root/.task")
	t.Setenv("TASKRC", "/root/.taskrc")

	tempDir := t.TempDir()
	env := TaskwarriorEnv(tempDir)

	var data, rc string
	for _, e := range env {
		switch {
		case strings.HasPrefix(e, "TASKDATA="):
			if data != "" {
				t.Fatal("duplicate TASKDATA")
			}
			data = strings.TrimPrefix(e, "TASKDATA=")
		case strings.HasPrefix(e, "TASKRC="):
			if rc != "" {
				t.Fatal("duplicate TASKRC")
			}
			rc = strings.TrimPrefix(e, "TASKRC=")
		}
	}

	assert.Equal(t, tempDir, data)
	assert.Equal(t, filepath.Join(tempDir, "taskrc"), rc)
}

func Test_ValidateDependencies_EmptyList(t *testing.T) {
	depends := []string{}
	currentTaskUUID := "current-task-uuid"
	err := ValidateDependencies(depends, currentTaskUUID)
	assert.NoError(t, err)
}

// Circular Dependency Detection Tests
func Test_detectCycle_NoCycle(t *testing.T) { //A -> B -> C
	graph := map[string][]string{
		"A": {"B"},
		"B": {"C"},
		"C": {},
	}

	hasCycle := detectCycle(graph, "A")
	assert.False(t, hasCycle, "Should not detect cycle in linear dependency")
}

func Test_detectCycle_SimpleCycle(t *testing.T) { // A -> B -> A
	graph := map[string][]string{
		"A": {"B"},
		"B": {"A"},
	}

	hasCycle := detectCycle(graph, "A")
	assert.True(t, hasCycle, "Should detect simple cycle A -> B -> A")
}

func Test_detectCycle_ComplexCycle(t *testing.T) { // A -> B -> C -> A
	graph := map[string][]string{
		"A": {"B"},
		"B": {"C"},
		"C": {"A"},
	}

	hasCycle := detectCycle(graph, "A")
	assert.True(t, hasCycle, "Should detect complex cycle A -> B -> C -> A")
}
func TestConvertISOToTaskwarriorFormat(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected string
		hasError bool
	}{
		{
			name:     "ISO datetime with milliseconds (frontend format)",
			input:    "2025-12-27T14:30:00.000Z",
			expected: "2025-12-27T14:30:00",
			hasError: false,
		},
		{
			name:     "ISO datetime at midnight (explicit datetime)",
			input:    "2025-12-27T00:00:00.000Z",
			expected: "2025-12-27T00:00:00",
			hasError: false,
		},
		{
			name:     "Date only format",
			input:    "2025-12-27",
			expected: "2025-12-27",
			hasError: false,
		},
		{
			name:     "Empty string",
			input:    "",
			expected: "",
			hasError: false,
		},
		{
			name:     "Invalid format",
			input:    "invalid-date",
			expected: "",
			hasError: true,
		},
		{
			name:     "Compact ISO datetime format (Taskwarrior export)",
			input:    "20260128T000000Z",
			expected: "2026-01-28T00:00:00",
			hasError: false,
		},
		{
			name:     "Compact ISO datetime format with time",
			input:    "20260128T143000Z",
			expected: "2026-01-28T14:30:00",
			hasError: false,
		},
		{
			name:     "Compact date only format",
			input:    "20260128",
			expected: "2026-01-28",
			hasError: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result, err := ConvertISOToTaskwarriorFormat(tt.input)

			if tt.hasError {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
				assert.Equal(t, tt.expected, result)
			}
		})
	}
}

func TestValidateTaskUUIDs(t *testing.T) {
	valid := "123e4567-e89b-12d3-a456-426614174000"
	assert.NoError(t, ValidateTaskUUIDs(valid))
	assert.NoError(t, ValidateTaskUUIDs(valid, strings.ToUpper(valid)))

	for _, id := range []string{
		"", "1", "not-a-uuid", "status:pending", " " + valid, valid + "\n",
		"{" + valid + "}", "urn:uuid:" + valid, strings.ReplaceAll(valid, "-", ""),
	} {
		assert.Error(t, ValidateTaskUUIDs(id), "%q", id)
		assert.Error(t, ValidateTaskUUIDs(valid, id), "%q", id)
	}
}
