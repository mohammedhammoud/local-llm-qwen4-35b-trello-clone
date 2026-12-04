import { useEffect, useState } from 'react';
import type { Card } from '../types';

interface CardModalProps {
  card: Card;
  onSave: (cardId: number, title: string, description: string) => Promise<void>;
  onDelete: (cardId: number) => Promise<void>;
  onClose: () => void;
}

export function CardModal({ card, onSave, onDelete, onClose }: CardModalProps) {
  const [title, setTitle] = useState(card.title);
  const [description, setDescription] = useState(card.description);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleSave() {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      return;
    }
    setSaving(true);
    await onSave(card.id, trimmedTitle, description.trim());
    setSaving(false);
    onClose();
  }

  async function handleDelete() {
    if (!window.confirm('Delete this card?')) {
      return;
    }
    await onDelete(card.id);
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <header className="modal-header">
          <textarea
            className="modal-title-input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            rows={1}
            maxLength={1000}
            aria-label="Card title"
            autoFocus
          />
          <button type="button" className="icon-button" title="Close" onClick={onClose}>
            ×
          </button>
        </header>

        <label className="field">
          <span>Description</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={6}
            maxLength={10000}
            placeholder="Add a more detailed description…"
          />
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-danger" onClick={handleDelete}>
            Delete
          </button>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving || title.trim().length === 0}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}