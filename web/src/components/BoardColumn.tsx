import { useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CardItem } from './CardItem';
import type { BoardList, Card } from '../types';

interface BoardColumnProps {
  list: BoardList;
  onRenameList: (listId: number, title: string) => void;
  onDeleteList: (listId: number) => void;
  onAddCard: (listId: number, title: string) => Promise<void>;
  onOpenCard: (card: Card) => void;
}

export function BoardColumn({
  list,
  onRenameList,
  onDeleteList,
  onAddCard,
  onOpenCard,
}: BoardColumnProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `list-${list.id}`,
  });
  const [addingCard, setAddingCard] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [titleDraft, setTitleDraft] = useState<string | null>(null);

  const columnStyle: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  function commitTitle(): void {
    if (titleDraft === null) {
      return;
    }
    const trimmed = titleDraft.trim();
    setTitleDraft(null);
    if (trimmed.length > 0 && trimmed !== list.title) {
      onRenameList(list.id, trimmed);
    }
  }

  async function submitNewCard(event: FormEvent) {
    event.preventDefault();
    const title = newCardTitle.trim();
    if (title.length === 0) {
      setAddingCard(false);
      return;
    }
    setNewCardTitle('');
    await onAddCard(list.id, title);
  }

  function handleNewCardKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitNewCard(event);
    }
    if (event.key === 'Escape') {
      setNewCardTitle('');
      setAddingCard(false);
    }
  }

  return (
    <section ref={setNodeRef} style={columnStyle} className="board-column">
      <header
        className="column-header"
        {...attributes}
        {...listeners}
      >
        <input
          className="column-title-input"
          value={titleDraft ?? list.title}
          onChange={(event) => setTitleDraft(event.target.value)}
          onBlur={commitTitle}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            }
            if (event.key === 'Escape') {
              setTitleDraft(null);
              event.currentTarget.blur();
            }
          }}
          onPointerDown={(event) => event.stopPropagation()}
          maxLength={200}
          aria-label="List title"
        />
        <button
          type="button"
          className="icon-button"
          title="Delete list"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => {
            if (window.confirm(`Delete list "${list.title}" and all its cards?`)) {
              onDeleteList(list.id);
            }
          }}
        >
          ×
        </button>
      </header>

      <div className="column-cards">
        {list.cards.map((card) => (
          <CardItem key={card.id} card={card} onOpen={onOpenCard} />
        ))}
      </div>

      <footer className="column-footer">
        {addingCard ? (
          <form onSubmit={submitNewCard} className="add-card-form">
            <textarea
              autoFocus
              value={newCardTitle}
              onChange={(event) => setNewCardTitle(event.target.value)}
              onKeyDown={handleNewCardKeyDown}
              placeholder="Enter a title for this card…"
              rows={2}
              maxLength={1000}
            />
            <div className="add-card-actions">
              <button type="submit" className="btn btn-primary btn-small">
                Add card
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  setNewCardTitle('');
                  setAddingCard(false);
                }}
              >
                ×
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="add-card-button" onClick={() => setAddingCard(true)}>
            + Add a card
          </button>
        )}
      </footer>
    </section>
  );
}