import { Router } from 'express';
import { z } from 'zod';
import {
  buildBoardPayload,
  createList,
  db,
  getBoardRole,
  getList,
  renumberLists,
} from '../db.js';
import { ApiError, asyncHandler } from '../errors.js';
import { currentUser, requireAuth } from '../middleware.js';

const createListSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
});

const updateListSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
});

const reorderListsSchema = z.object({
  listIds: z.array(z.number().int().positive()).min(1),
});

function boardIdForList(listId: number): number | undefined {
  const list = getList(listId);
  return list?.board_id;
}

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

export const listsRouter = Router();

listsRouter.use(requireAuth);

// POST /api/boards/:id/lists
listsRouter.post(
  '/boards/:id/lists',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boardId = Number(req.params.id);
    if (!Number.isInteger(boardId) || boardId <= 0) {
      throw new ApiError(404, 'Board not found');
    }
    requireBoardMember(boardId, user.id);
    const body = createListSchema.parse(req.body);
    const list = createList(boardId, body.title);
    res.status(201).json({ list: { id: list.id, title: list.title } });
  })
);

listsRouter.patch(
  '/lists/:id',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const listId = Number(req.params.id);
    if (!Number.isInteger(listId) || listId <= 0) {
      throw new ApiError(404, 'List not found');
    }
    requireBoardMember(boardIdForList(listId), user.id);
    const body = updateListSchema.parse(req.body);
    db.prepare('UPDATE lists SET title = ? WHERE id = ?').run(body.title, listId);
    res.json({ list: { id: listId, title: body.title } });
  })
);

listsRouter.delete(
  '/lists/:id',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const listId = Number(req.params.id);
    if (!Number.isInteger(listId) || listId <= 0) {
      throw new ApiError(404, 'List not found');
    }
    requireBoardMember(boardIdForList(listId), user.id);
    db.prepare('DELETE FROM lists WHERE id = ?').run(listId);
    res.status(204).end();
  })
);

listsRouter.post(
  '/boards/:id/lists/reorder',
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boardId = Number(req.params.id);
    if (!Number.isInteger(boardId) || boardId <= 0) {
      throw new ApiError(404, 'Board not found');
    }
    requireBoardMember(boardId, user.id);
    const body = reorderListsSchema.parse(req.body);
    const existingIds = (db
      .prepare('SELECT id FROM lists WHERE board_id = ?')
      .all(boardId) as Array<{ id: number }>).map((row) => row.id);
    const isPermutation =
      existingIds.length === body.listIds.length &&
      [...body.listIds].sort((a, b) => a - b).every((id, index) => id === existingIds[index]);
    if (!isPermutation) {
      throw new ApiError(400, 'listIds must contain every list on the board exactly once');
    }
    renumberLists(body.listIds);
    res.json({ board: buildBoardPayload(boardId, user.id) });
  })
);