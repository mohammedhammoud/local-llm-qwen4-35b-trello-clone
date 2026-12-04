import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { request } from '../api';
import { useAuth } from '../auth';
import type { BoardSummary } from '../types';

export function HomePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [boards, setBoards] = useState<BoardSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    request<{ boards: BoardSummary[] }>('/boards')
      .then((data) => setBoards(data.boards))
      .catch(() => setError('Could not load your boards'));
  }, []);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const title = newTitle.trim();
    if (title.length === 0) {
      return;
    }
    setCreating(true);
    try {
      const data = await request<{ board: BoardSummary }>('/boards', {
        method: 'POST',
        body: { title },
      });
      navigate(`/boards/${data.board.id}`);
    } catch {
      setError('Could not create the board');
      setCreating(false);
    }
  }

  async function handleDeleteBoard(board: BoardSummary) {
    if (!window.confirm(`Delete board "${board.title}"? This cannot be undone.`)) {
      return;
    }
    try {
      await request(`/boards/${board.id}`, { method: 'DELETE' });
      setBoards((current) => (current === null ? null : current.filter((b) => b.id !== board.id)));
    } catch {
      setError('Could not delete the board');
    }
  }

  return (
    <div className="home-page">
      <header className="topbar">
        <div className="topbar-left">
          <span className="auth-logo-mark small" />
          <h1>
            <Link to="/">My boards</Link>
          </h1>
        </div>
        <div className="topbar-right">
          <span className="user-chip" title={user?.email}>
            {user?.name}
          </span>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <main className="home-main">
        {error !== null && <p className="form-error">{error}</p>}
        {boards === null ? (
          <div className="app-loading">
            <div className="spinner" />
          </div>
        ) : boards.length === 0 ? (
          <div className="empty-state">
            <h2>No boards yet</h2>
            <p>Create your first board to start organizing cards.</p>
          </div>
        ) : (
          <div className="board-grid">
            {boards.map((board) => (
              <div key={board.id} className="board-tile">
                <Link to={`/boards/${board.id}`} className="board-tile-link">
                  <span className="board-tile-title">{board.title}</span>
                  <span className={`role-badge ${board.role}`}>{board.role}</span>
                </Link>
                {board.role === 'owner' && (
                  <button
                    type="button"
                    className="board-tile-delete"
                    title="Delete board"
                    onClick={() => handleDeleteBoard(board)}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <form className="create-board-form" onSubmit={handleCreate}>
          <input
            type="text"
            placeholder="Create a new board…"
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            maxLength={200}
          />
          <button type="submit" className="btn btn-primary" disabled={creating}>
            Create
          </button>
        </form>
      </main>
    </div>
  );
}