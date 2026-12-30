package controllers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const validTaskUUID = "123e4567-e89b-12d3-a456-426614174000"

func Test_TaskHandlers_OnlyAcceptUUIDs(t *testing.T) {
	previous := GlobalJobQueue
	t.Cleanup(func() { GlobalJobQueue = previous })

	single := func(id string) interface{} { return id }
	// The valid ID comes first, so checking only the first one is not enough.
	bulk := func(id string) interface{} { return []string{validTaskUUID, id} }
	handlers := []struct {
		name    string
		handler http.HandlerFunc
		field   string
		value   func(string) interface{}
	}{
		{"edit", EditTaskHandler, "taskuuid", single},
		{"modify", ModifyTaskHandler, "taskuuid", single},
		{"complete", CompleteTaskHandler, "taskuuid", single},
		{"delete", DeleteTaskHandler, "taskuuid", single},
		{"bulk complete", BulkCompleteTaskHandler, "taskuuids", bulk},
		{"bulk delete", BulkDeleteTaskHandler, "taskuuids", bulk},
	}

	for _, h := range handlers {
		send := func(id string) (*httptest.ResponseRecorder, int) {
			// No worker reads this queue, so accepted jobs stay in it and never run.
			GlobalJobQueue = &JobQueue{jobChannel: make(chan Job, 1)}
			body, err := json.Marshal(map[string]interface{}{
				"email":            "test@example.com",
				"encryptionSecret": "secret",
				"UUID":             "test-uuid",
				"description":      "description",
				h.field:            h.value(id),
			})
			require.NoError(t, err)
			rr := httptest.NewRecorder()
			h.handler(rr, httptest.NewRequest(http.MethodPost, "/", strings.NewReader(string(body))))
			return rr, len(GlobalJobQueue.jobChannel)
		}

		t.Run(h.name+" accepts a UUID", func(t *testing.T) {
			rr, queued := send(validTaskUUID)
			assert.Equal(t, http.StatusAccepted, rr.Code, rr.Body.String())
			assert.Equal(t, 1, queued)
		})
		for _, id := range []string{"not-a-uuid", "1", "status:pending", validTaskUUID + " 1"} {
			t.Run(h.name+" rejects "+id, func(t *testing.T) {
				rr, queued := send(id)
				assert.Equal(t, http.StatusBadRequest, rr.Code)
				assert.Contains(t, rr.Body.String(), "task UUID is not valid")
				assert.Zero(t, queued)
			})
		}
	}
}
