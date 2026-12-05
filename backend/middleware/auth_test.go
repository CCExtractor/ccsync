package middleware

import (
	"encoding/gob"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gorilla/sessions"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func init() {
	gob.Register(map[string]interface{}{})
}

func newTestStore() *sessions.CookieStore {
	return sessions.NewCookieStore([]byte("test-session-key-0123456789abcdef"))
}

// sessionCookie returns a cookie for a session logged in as the given user.
func sessionCookie(t *testing.T, store *sessions.CookieStore, email, uuid, secret string) *http.Cookie {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rr := httptest.NewRecorder()
	session, err := store.Get(req, "session-name")
	require.NoError(t, err)
	session.Values["user"] = map[string]interface{}{
		"email":             email,
		"uuid":              uuid,
		"encryption_secret": secret,
	}
	require.NoError(t, session.Save(req, rr))
	cookies := rr.Result().Cookies()
	require.NotEmpty(t, cookies)
	return cookies[0]
}

func TestAuthMiddleware_GetUsesSessionCredentialsNotClientHeaders(t *testing.T) {
	store := newTestStore()
	var gotEmail, gotUUID, gotSecret string
	handler := AuthMiddleware(store)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotEmail = r.Header.Get("X-User-Email")
		gotUUID = r.Header.Get("X-User-UUID")
		gotSecret = r.Header.Get("X-Encryption-Secret")
	}))

	// Logged in as user A, but sending user B's credentials in the headers.
	req := httptest.NewRequest(http.MethodGet, "/tasks", nil)
	req.AddCookie(sessionCookie(t, store, "a@example.com", "uuid-a", "secret-a"))
	req.Header.Set("X-User-Email", "b@example.com")
	req.Header.Set("X-User-UUID", "uuid-b")
	req.Header.Set("X-Encryption-Secret", "secret-b")
	rr := httptest.NewRecorder()
	handler.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)
	assert.Equal(t, "a@example.com", gotEmail)
	assert.Equal(t, "uuid-a", gotUUID)
	assert.Equal(t, "secret-a", gotSecret)
}

func TestAuthMiddleware_GetWithoutHeadersGetsSessionCredentials(t *testing.T) {
	store := newTestStore()
	var gotEmail, gotUUID, gotSecret string
	handler := AuthMiddleware(store)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotEmail = r.Header.Get("X-User-Email")
		gotUUID = r.Header.Get("X-User-UUID")
		gotSecret = r.Header.Get("X-Encryption-Secret")
	}))

	req := httptest.NewRequest(http.MethodGet, "/tasks", nil)
	req.AddCookie(sessionCookie(t, store, "a@example.com", "uuid-a", "secret-a"))
	rr := httptest.NewRecorder()
	handler.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)
	assert.Equal(t, "a@example.com", gotEmail)
	assert.Equal(t, "uuid-a", gotUUID)
	assert.Equal(t, "secret-a", gotSecret)
}

func TestAuthMiddleware_PostBodyCredentialsOverwrittenFromSession(t *testing.T) {
	store := newTestStore()
	var body map[string]interface{}
	handler := AuthMiddleware(store)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(r.Body)
		require.NoError(t, err)
		require.NoError(t, json.Unmarshal(raw, &body))
	}))

	req := httptest.NewRequest(http.MethodPost, "/add-task", strings.NewReader(
		`{"email":"b@example.com","UUID":"uuid-b","encryptionSecret":"secret-b","description":"x"}`,
	))
	req.AddCookie(sessionCookie(t, store, "a@example.com", "uuid-a", "secret-a"))
	rr := httptest.NewRecorder()
	handler.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusOK, rr.Code)
	assert.Equal(t, "a@example.com", body["email"])
	assert.Equal(t, "uuid-a", body["UUID"])
	assert.Equal(t, "secret-a", body["encryptionSecret"])
	assert.Equal(t, "x", body["description"])
}

func TestAuthMiddleware_RejectsRequestWithoutSession(t *testing.T) {
	store := newTestStore()
	called := false
	handler := AuthMiddleware(store)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))

	req := httptest.NewRequest(http.MethodGet, "/tasks", nil)
	req.Header.Set("X-User-Email", "b@example.com")
	req.Header.Set("X-User-UUID", "uuid-b")
	req.Header.Set("X-Encryption-Secret", "secret-b")
	rr := httptest.NewRecorder()
	handler.ServeHTTP(rr, req)

	assert.Equal(t, http.StatusUnauthorized, rr.Code)
	assert.False(t, called)
}
