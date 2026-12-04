import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  addBoardMember,
  buildBoardPayload,
  createBoard,
  db,
  findUserByEmail,
  getBoardRole,
  listBoardsForUser,
  removeBoardMember,
  type BoardRow,
} from '../db.js';
import { ApiError, asyncHandler } from '../errors.js';
import { currentUser, requireAuth } from '../middleware.js';

const createBoardSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
});

const updateBoardSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
});

const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
});

function publicBoardSummary(board: BoardRow, role: 'owner' | 'member'): {
  id: number;
  title: string;
  role: 'owner' | 'member';
} {
  return { id: board.id, title: board.title, role };
}

function requireBoardRole(
  boardId: number,
  userId: number,
  role: 'owner' | 'member'
): void {
  const actual = getBoardRole(boardId, userId);
  if (actual === undefined) {
    throw new ApiError(404, 'Board not found');
  }
  if (role === 'owner' && actual !== 'owner') {
    throw new ApiError(403, 'Only the board owner can do this');
  }
}

function parseBoardId(req: Request): number {
  const boardId = Number(req.params.id);
  if (!Number.isInteger(boardId) || boardId <= 0) {
    throw new ApiError(404, 'Board not found');
  }
  return boardId;
}

export const boardsRouter = Router();

boardsRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boards = listBoardsForUser(user.id).map((board) =>
      publicBoardSummary(board, getBoardRole(board.id, user.id) ?? 'member')
    );
    res.json({ boards });
  })
);

boardsRouter.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const body = createBoardSchema.parse(req.body);
    const board = createBoard(user.id, body.title);
    res.status(201).json({ board: publicBoardSummary(board, 'owner') });
  })
);

boardsRouter.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boardId = parseBoardId(req);
    requireBoardRole(boardId, user.id, 'member');
    res.json({ board: buildBoardPayload(boardId, user.id) });
  })
);

boardsRouter.patch(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boardId = parseBoardId(req);
    requireBoardRole(boardId, user.id, 'member');
    const body = updateBoardSchema.parse(req.body);
    db.prepare('UPDATE boards SET title = ? WHERE id = ?').run(body.title, boardId);
    res.json({ board: { id: boardId, title: body.title } });
  })
);

boardsRouter.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boardId = parseBoardId(req);
    requireBoardRole(boardId, user.id, 'owner');
    db.prepare('DELETE FROM boards WHERE id = ?').run(boardId);
    res.status(204).end();
  })
);

boardsRouter.post(
  '/:id/members',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    const boardId = parseBoardId(req);
    requireBoardRole(boardId, user.id, 'owner');
    const body = addMemberSchema.parse(req.body);
    const invitee = findUserByEmail(body.email);
    if (invitee === undefined) {
      throw new ApiError(404, 'No user found with that email');
    }
    if (getBoardRole(boardId, invitee.id) !== undefined) {
      throw new ApiError(409, 'That user is already a member of this board');
    }
    addBoardMember(boardId, invitee.id);
    res.json({ members: buildBoardPayload(boardId, user.id).members });
  })
);

boardsRouter.delete(
  '/:id/members/:userId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const actor = currentUser(req);
    const boardId = parseBoardId(req);
    requireBoardRole(boardId, actor.id, 'owner');
    const targetUserId = Number(req.params.userId);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      throw new ApiError(404, 'User not found');
    }
    if (getBoardRole(boardId, targetUserId) === 'owner') {
      throw new ApiError(400, 'The board owner cannot be removed');
    }
    removeBoardMember(boardId, targetUserId);
    res.json({ members: buildBoardPayload(boardId, actor.id).members });
  })
);

boardsRouter.post(
  '/:id/leave',
  requireAuth,
  asyncHandler(async (req, res) => {
    const actor = currentUser(req);
    const boardId = parseBoardId(req);
    requireBoardRole(boardId, actor.id, 'member');
    removeBoardMember(boardId, actor.id);
    res.status(204).end();
  })
);