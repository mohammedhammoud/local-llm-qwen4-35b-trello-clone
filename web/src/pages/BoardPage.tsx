import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { ApiError, request } from '../api';
import { BoardColumn } from '../components/BoardColumn';
import { CardModal } from '../components/CardModal';
import type { BoardDetail, BoardList, Card } from '../types';

function columnSortableId(listId: number): string {
  return `list-${listId}`;
}

function parseColumnSortableId(id: string): number {
  return Number(id.slice('list-'.length));
}

function findListIndexByCardId(lists: BoardList[], cardId: number): number {
  return lists.findIndex((list) => list.cards.some((card) => card.id === cardId));
}

export function BoardPage() {
  const { boardId: boardIdParam } = useParams();
  const navigate = useNavigate();
  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [lists, setLists] = useState<BoardList[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openCard, setOpenCard] = useState<Card | null>(null);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [addingList, setAddingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const serverListsRef = useRef<BoardList[]>([]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const showError = useCallback((err: unknown) => {
    setError(err instanceof ApiError ? err.message : 'Something went wrong');
  }, []);

  const applyPayload = useCallback((payload: BoardDetail) => {
    setBoard(payload);
    setLists(payload.lists);
    serverListsRef.current = payload.lists;
    setError(null);
  }, []);

  useEffect(() => {
    const boardId = Number(boardIdParam);
    if (!Number.isInteger(boardId) || boardId <= 0) {
      navigate('/', { replace: true });
      return;
    }
    let cancelled = false;
    request<{ board: BoardDetail }>(`/boards/${boardId}`)
      .then((data) => {
        if (!cancelled) {
          applyPayload(data.board);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          showError(err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [boardIdParam, navigate, applyPayload, showError]);

  function handleDragOver(event: DragOverEvent): void {
    const { active, over } = event;
    if (over == null) {
      return;
    }
    setLists((prev) => {
      if (prev === null) {
        return prev;
      }
      if (typeof active.id === 'number') {
        const activeCardId = active.id;
        const sourceIndex = findListIndexByCardId(prev, activeCardId);
        if (sourceIndex === -1) {
          return prev;
        }
        const next = prev.map((list) => ({ ...list, cards: [...list.cards] }));
        const source = next[sourceIndex];
        const fromIndex = source.cards.findIndex((card) => card.id === activeCardId);
        const [movedCard] = source.cards.splice(fromIndex, 1);

        let destIndex: number;
        let insertIndex: number;
        if (typeof over.id === 'number') {
          if (over.id === activeCardId) {
            return prev;
          }
          destIndex = findListIndexByCardId(next, over.id);
          if (destIndex === -1) {
            return prev;
          }
          insertIndex = next[destIndex].cards.findIndex((card) => card.id === over.id);
        } else {
          const columnId = parseColumnSortableId(String(over.id));
          destIndex = next.findIndex((list) => list.id === columnId);
          if (destIndex === -1) {
            return prev;
          }
          insertIndex = next[destIndex].cards.length;
        }
        const destination = next[destIndex];
        const clamped = Math.max(0, Math.min(insertIndex, destination.cards.length));
        destination.cards.splice(clamped, 0, movedCard);
        return next;
      }

      if (typeof over.id === 'string') {
        const overColumnId = parseColumnSortableId(over.id);
        const fromIndex = prev.findIndex((list) => columnSortableId(list.id) === active.id);
        const toIndex = prev.findIndex((list) => list.id === overColumnId);
        if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
          return prev;
        }
        return arrayMove(prev, fromIndex, toIndex);
      }
      return prev;
    });
  }

  async function handleDragEnd(event: DragEndEvent): Promise<void> {
    const { active, over } = event;
    if (over == null || lists === null) {
      setLists(serverListsRef.current);
      return;
    }

    if (typeof active.id === 'string') {
      const orderedListIds = lists.map((list) => list.id);
      try {
        const data = await request<{ board: BoardDetail }>(
          `/boards/${boardIdParam}/lists/reorder`,
          { method: 'POST', body: { listIds: orderedListIds } }
        );
        applyPayload(data.board);
      } catch (err) {
        setLists(serverListsRef.current);
        showError(err);
      }
      return;
    }

    const cardId = active.id;
    const overId = over.id;
    const targetListIndex =
      typeof overId === 'number'
        ? findListIndexByCardId(lists, overId)
        : lists.findIndex((list) => list.id === parseColumnSortableId(overId));
    if (targetListIndex === -1) {
      setLists(serverListsRef.current);
      return;
    }
    const targetList = lists[targetListIndex];
    const activeIndex = targetList.cards.findIndex((card) => card.id === cardId);
    const beforeCardId =
      activeIndex >= 0 && activeIndex + 1 < targetList.cards.length
        ? targetList.cards[activeIndex + 1].id
        : null;

    try {
      const data = await request<{ board: BoardDetail }>(`/cards/${cardId}/move`, {
        method: 'PATCH',
        body: { listId: targetList.id, beforeCardId },
      });
      applyPayload(data.board);
    } catch (err) {
      setLists(serverListsRef.current);
      showError(err);
    }
  }

  async function handleRenameBoardTitle(): Promise<void> {
    if (titleDraft === null || board === null) {
      return;
    }
    const trimmed = titleDraft.trim();
    setTitleDraft(null);
    if (trimmed.length === 0 || trimmed === board.title) {
      return;
    }
    const previous = board.title;
    setBoard({ ...board, title: trimmed });
    try {
      await request(`/boards/${board.id}`, { method: 'PATCH', body: { title: trimmed } });
    } catch (err) {
      setBoard({ ...board, title: previous });
      showError(err);
    }
  }

  async function handleRenameList(listId: number, title: string): Promise<void> {
    try {
      await request(`/lists/${listId}`, { method: 'PATCH', body: { title } });
      setLists((prev) =>
        prev === null ? prev : prev.map((list) => (list.id === listId ? { ...list, title } : list))
      );
    } catch (err) {
      showError(err);
    }
  }

  async function handleDeleteList(listId: number): Promise<void> {
    try {
      await request(`/lists/${listId}`, { method: 'DELETE' });
      setLists((prev) => (prev === null ? prev : prev.filter((list) => list.id !== listId)));
    } catch (err) {
      showError(err);
    }
  }

  async function handleAddList(event: FormEvent): Promise<void> {
    event.preventDefault();
    const title = newListTitle.trim();
    if (title.length === 0) {
      setAddingList(false);
      return;
    }
    setNewListTitle('');
    try {
      await request(`/boards/${boardIdParam}/lists`, { method: 'POST', body: { title } });
      const data = await request<{ board: BoardDetail }>(`/boards/${boardIdParam}`);
      applyPayload(data.board);
    } catch (err) {
      showError(err);
    }
  }

  async function handleAddCard(listId: number, title: string): Promise<void> {
    try {
      await request(`/lists/${listId}/cards`, { method: 'POST', body: { title } });
      const data = await request<{ board: BoardDetail }>(`/boards/${boardIdParam}`);
      applyPayload(data.board);
    } catch (err) {
      showError(err);
    }
  }

  async function handleSaveCard(cardId: number, title: string, description: string): Promise<void> {
    try {
      await request(`/cards/${cardId}`, { method: 'PATCH', body: { title, description } });
      setLists((prev) =>
        prev === null
          ? prev
          : prev.map((list) => ({
              ...list,
              cards: list.cards.map((card) =>
                card.id === cardId ? { ...card, title, description } : card
              ),
            }))
      );
      if (openCard !== null && openCard.id === cardId) {
        setOpenCard({ ...openCard, title, description });
      }
    } catch (err) {
      showError(err);
    }
  }

  async function handleDeleteCard(cardId: number): Promise<void> {
    try {
      await request(`/cards/${cardId}`, { method: 'DELETE' });
      setLists((prev) =>
        prev === null
          ? prev
          : prev.map((list) => ({
              ...list,
              cards: list.cards.filter((card) => card.id !== cardId),
            }))
      );
    } catch (err) {
      showError(err);
    }
  }

  async function handleInviteMember(event: FormEvent): Promise<void> {
    event.preventDefault();
    const email = inviteEmail.trim();
    if (email.length === 0) {
      return;
    }
    setInviteEmail('');
    try {
      const data = await request<{ members: BoardDetail['members'] }>(
        `/boards/${boardIdParam}/members`,
        { method: 'POST', body: { email } }
      );
      if (board !== null) {
        setBoard({ ...board, members: data.members });
      }
    } catch (err) {
      showError(err);
    }
  }

  async function handleRemoveMember(userId: number): Promise<void> {
    try {
      const data = await request<{ members: BoardDetail['members'] }>(
        `/boards/${boardIdParam}/members/${userId}`,
        { method: 'DELETE' }
      );
      if (board !== null) {
        setBoard({ ...board, members: data.members });
      }
    } catch (err) {
      showError(err);
    }
  }

  async function handleLeaveBoard(): Promise<void> {
    try {
      await request(`/boards/${boardIdParam}/leave`, { method: 'POST' });
      navigate('/', { replace: true });
    } catch (err) {
      showError(err);
    }
  }

  if (board === null || lists === null) {
    return (
      <div className="app-loading">
        {error !== null ? <p className="form-error">{error}</p> : <div className="spinner" />}
      </div>
    );
  }

  return (
    <div className="board-page">
      <header className="board-topbar">
        <div className="board-topbar-left">
          <Link to="/" className="btn btn-ghost" title="Back to all boards">
            ← Boards
          </Link>
          <input
            className="board-title-input"
            value={titleDraft ?? board.title}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={handleRenameBoardTitle}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              }
            }}
            maxLength={200}
            aria-label="Board title"
          />
        </div>
        <div className="board-topbar-right">
          <div className="member-chips">
            {board.members.map((member) => (
              <span
                key={member.id}
                className="member-chip"
                title={`${member.name} (${member.email})${board.role === 'owner' && member.role !== 'owner' ? ' — click to remove' : ''}`}
                onClick={() => {
                  if (board.role === 'owner' && member.role !== 'member') {
                    void handleRemoveMember(member.id);
                  }
                }}
              >
                {member.name.slice(0, 2).toUpperCase()}
              </span>
            ))}
          </div>
          {board.role === 'owner' && (
            <form className="invite-form" onSubmit={handleInviteMember}>
              <input
                type="email"
                placeholder="Invite by email…"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
              />
              <button type="submit" className="btn btn-ghost">
                Invite
              </button>
            </form>
          )}
          {board.role === 'member' && (
            <button type="button" className="btn btn-ghost" onClick={handleLeaveBoard}>
              Leave board
            </button>
          )}
        </div>
      </header>

      {error !== null && <p className="form-error board-error">{error}</p>}

      <main className="board-board">
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragOver={handleDragOver} onDragEnd={handleDragEnd}>
          <div className="board-lists">
            {lists.map((list) => (
              <BoardColumn
                key={list.id}
                list={list}
                onRenameList={handleRenameList}
                onDeleteList={handleDeleteList}
                onAddCard={handleAddCard}
                onOpenCard={setOpenCard}
              />
            ))}
            <div className="add-list">
              {addingList ? (
                <form onSubmit={handleAddList} className="add-card-form">
                  <textarea
                    autoFocus
                    value={newListTitle}
                    onChange={(event) => setNewListTitle(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        void handleAddList(event);
                      }
                      if (event.key === 'Escape') {
                        setNewListTitle('');
                        setAddingList(false);
                      }
                    }}
                    placeholder="Enter list title…"
                    rows={2}
                    maxLength={200}
                  />
                  <div className="add-card-actions">
                    <button type="submit" className="btn btn-primary btn-small">
                      Add list
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        setNewListTitle('');
                        setAddingList(false);
                      }}
                    >
                      ×
                    </button>
                  </div>
                </form>
              ) : (
                <button type="button" className="add-list-button" onClick={() => setAddingList(true)}>
                  + Add a list
                </button>
              )}
            </div>
          </div>
        </DndContext>
      </main>

      {openCard !== null && (
        <CardModal
          card={openCard}
          onSave={handleSaveCard}
          onDelete={handleDeleteCard}
          onClose={() => setOpenCard(null)}
        />
      )}
    </div>
  );
}