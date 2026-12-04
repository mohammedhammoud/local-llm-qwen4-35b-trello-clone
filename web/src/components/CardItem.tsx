import type { CSSProperties } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Card } from '../types';

interface CardItemProps {
  card: Card;
  onOpen: (card: Card) => void;
}

export function CardItem({ card, onOpen }: CardItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="card-item"
      {...attributes}
      {...listeners}
      onClick={() => onOpen(card)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          onOpen(card);
        }
      }}
      role="button"
      tabIndex={0}
    >
      <span className="card-title">{card.title}</span>
      {card.description.trim().length > 0 && <span className="card-hint">has description</span>}
    </div>
  );
}