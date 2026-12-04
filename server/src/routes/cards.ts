import { Router } from 'express';
import { z } from 'zod';
import {
  buildBoardPayload,
  createCard,
  db,
  getBoardRole,
  getCard,
  getList,
  renumberCards,
} from '../db.js';
import { ApiError, asyncHandler } from '../errors.js';
import { currentUser, requireAuth } from '../middleware.js';

const createCardSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(1000),
  description: z.string().trim().max(10000).optional(),
});

const updateCardSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(1000),
  description: z.string().trim().max(10000),
});

const moveCardSchema = z.object({
  listId: z.number().int().positive(),
  beforeCardId: z.number().int().positive().nullable(),
});

function requireBoardMember(boardId: number | undefined, userId: number): number {
  if (boardId === undefined) {
    throw new ApiError(404, 'Not found');
  }
  const role = getBoardRole(boardId, userId);
  if (role === undefined) {
    throw new ApiError(404, 'Not found');
  }
  return boardId;
}

export const cardsRouter = Router();

cardsRouter.use(requireAuth);

// POST /api/lists/:id/cards
cardsRouter.post(
  '/lists/:id/cards',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const listId = Number(req.params.id);
    if (!Number.isInteger(listId) || listId <= 0) {
      throw new ApiError(404, 'List not found');
    }
    const list = getList(listId);
    if (list === undefined) {
      throw new ApiError(404, 'List not found');
    }
    requireBoardMember(list.board_id, user.id);
    const body = createCardSchema.parse(req.body);
    const card = createCard(listId, body.title, body.description ?? '');
    res.status(201).json({ card: { ...card, list_id: listId } });
  })
);

cardsRouter.patch(
  '/cards/:id',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) {
      throw new ApiError(404, 'Card not found');
    }
    const card = getCard(cardId);
    if (card === undefined) {
      throw new ApiError(404, 'Card not found');
    }
    const list = getList(card.list_id);
    if (list === undefined) {
      throw new ApiError(404, 'Card not found');
    }
    requireBoardMember(list.board_id, user.id);
    const body = updateCardSchema.parse(req.body);
    db.prepare('UPDATE cards SET title = ?, description = ? WHERE id = ?').run(
      body.title,
      body.description,
      cardId
    );
    res.json({ card: { ...card, title: body.title, description: body.description } });
  })
);

cardsRouter.delete(
  '/cards/:id',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) {
      throw new ApiError(404, 'Card not found');
    }
    const card = getCard(cardId);
    if (card === undefined) {
      throw new ApiError(404, 'Card not found');
    }
    const list = getList(card.list_id);
    if (list === undefined) {
      throw new ApiError(404, 'Card not found');
    }
    requireBoardMember(list.board_id, user.id);
    db.prepare('DELETE FROM cards WHERE id = ?').run(cardId);
    res.status(204).end();
  })
);

cardsRouter.patch(
  '/cards/:id/move',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) {
      throw new ApiError(404, 'Card not found');
    }
    const card = getCard(cardId);
    if (card === undefined) {
      throw new ApiError(404, 'Card not found');
    }
    const sourceList = getList(card.list_id);
    if (sourceList === undefined) {
      throw new ApiError(404, 'Card not found');
    }
    requireBoardMember(sourceList.board_id, user.id);
    const body = moveCardSchema.parse(req.body);
    const targetList = getList(body.listId);
    if (targetList === undefined || targetList.board_id !== sourceList.board_id) {
      throw new ApiError(404, 'Target list not found');
    }

    const targetCardIds = (db
      .prepare('SELECT id FROM cards WHERE list_id = ? ORDER BY position, id')
      .all(body.listId) as Array<{ id: number }>).map((row) => row.id);

    let insertIndex = targetCardIds.length;
    if (body.beforeCardId !== null) {
      const beforeIndex = targetCardIds.indexOf(body.beforeCardId);
      if (beforeIndex >= 0) {
        insertIndex = beforeIndex;
      }
    }

    const orderedIds = targetCardIds.filter((id) => id !== cardId);
    orderedIds.splice(insertIndex, 0, cardId);
    renumberCards(body.listId, orderedIds);

    res.json({ board: buildBoardPayload(sourceList.board_id, user.id) });
  })
);