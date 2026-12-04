import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';

const dataDir = process.env.DATA_DIR ?? join(process.cwd(), 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new Database(join(dataDir, 'trello.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS board_members (
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  PRIMARY KEY (board_id, user_id)
);

CREATE TABLE IF NOT EXISTS lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
}

export interface BoardRow {
  id: number;
  owner_id: number;
  title: string;
  created_at: string;
}

export interface ListRow {
  id: number;
  board_id: number;
  title: string;
  position: number;
}

export interface CardRow {
  id: number;
  list_id: number;
  title: string;
  description: string;
  position: number;
}

export interface MemberRow {
  id: number;
  name: string;
  email: string;
  role: 'owner' | 'member';
}

const findUserByEmailStmt = db.prepare<[string], UserRow>(
  'SELECT * FROM users WHERE email = ?'
);
const findUserByIdStmt = db.prepare<[number], UserRow | undefined>(
  'SELECT id, name, email, password_hash FROM users WHERE id = ?'
);
const insertUserStmt = db.prepare<[string, string, string], { lastInsertRowid: number }>(
  'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
);
const listBoardsForUserStmt = db.prepare<[number], BoardRow>(
  `SELECT b.* FROM boards b
   JOIN board_members m ON m.board_id = b.id
   WHERE m.user_id = ?
   ORDER BY b.created_at DESC, b.id DESC`
);
const findBoardStmt = db.prepare<[number], BoardRow | undefined>(
  'SELECT * FROM boards WHERE id = ?'
);
const insertBoardStmt = db.prepare<[number, string], { lastInsertRowid: number }>(
  'INSERT INTO boards (owner_id, title) VALUES (?, ?)'
);
const findMembershipStmt = db.prepare<[number, number], { role: 'owner' | 'member' }>(
  'SELECT role FROM board_members WHERE board_id = ? AND user_id = ?'
);
const insertMembershipStmt = db.prepare<[number, number, string]>(
  'INSERT INTO board_members (board_id, user_id, role) VALUES (?, ?, ?)'
);
const deleteMembershipStmt = db.prepare<[number, number], void>(
  'DELETE FROM board_members WHERE board_id = ? AND user_id = ?'
);
const listMembersStmt = db.prepare<[number], MemberRow>(
  `SELECT u.id, u.name, u.email, m.role
   FROM board_members m
   JOIN users u ON u.id = m.user_id
   WHERE m.board_id = ?
   ORDER BY CASE m.role WHEN 'owner' THEN 0 ELSE 1 END, u.name`
);
const listListsStmt = db.prepare<[number], ListRow>(
  'SELECT * FROM lists WHERE board_id = ? ORDER BY position, id'
);
const listCardsForBoardStmt = db.prepare<[number], CardRow>(
  `SELECT c.* FROM cards c
   JOIN lists l ON l.id = c.list_id
   WHERE l.board_id = ?
   ORDER BY c.position, c.id`
);
const findCardStmt = db.prepare<[number], CardRow | undefined>(
  'SELECT * FROM cards WHERE id = ?'
);
const findListStmt = db.prepare<[number], ListRow | undefined>(
  'SELECT * FROM lists WHERE id = ?'
);
const maxListPositionStmt = db.prepare<[number], number>(
  'SELECT COALESCE(MAX(position), 0) FROM lists WHERE board_id = ?'
);
const maxCardPositionStmt = db.prepare<[number], number>(
  'SELECT COALESCE(MAX(position), 0) FROM cards WHERE list_id = ?'
);
const insertListStmt = db.prepare<[number, string, number], { lastInsertRowid: number }>(
  'INSERT INTO lists (board_id, title, position) VALUES (?, ?, ?)'
);
const insertCardStmt = db.prepare<[number, string, string, number], { lastInsertRowid: number }>(
  'INSERT INTO cards (list_id, title, description, position) VALUES (?, ?, ?, ?)'
);

export function findUserByEmail(email: string): UserRow | undefined {
  return findUserByEmailStmt.get(email);
}

export function findUserById(id: number): UserRow | undefined {
  return findUserByIdStmt.get(id);
}

export function createUser(name: string, email: string, passwordHash: string): UserRow {
  const { lastInsertRowid } = insertUserStmt.run(name, email, passwordHash);
  const user = findUserByIdStmt.get(Number(lastInsertRowid));
  if (user === undefined) {
    throw new Error('Failed to create user');
  }
  return user;
}

export function listBoardsForUser(userId: number): BoardRow[] {
  return listBoardsForUserStmt.all(userId);
}

export function getBoard(boardId: number): BoardRow | undefined {
  return findBoardStmt.get(boardId);
}

export function createBoard(ownerId: number, title: string): BoardRow {
  const transaction = db.transaction(() => {
    const { lastInsertRowid } = insertBoardStmt.run(ownerId, title);
    const board = findBoardStmt.get(Number(lastInsertRowid));
    if (board === undefined) {
      throw new Error('Failed to create board');
    }
    insertMembershipStmt.run(board.id, ownerId, 'owner');
    return board;
  });
  return transaction();
}

export function getBoardRole(boardId: number, userId: number): 'owner' | 'member' | undefined {
  return findMembershipStmt.get(boardId, userId)?.role;
}

export function addBoardMember(boardId: number, userId: number): void {
  insertMembershipStmt.run(boardId, userId, 'member');
}

export function removeBoardMember(boardId: number, userId: number): void {
  deleteMembershipStmt.run(boardId, userId);
}

export function listBoardMembers(boardId: number): MemberRow[] {
  return listMembersStmt.all(boardId);
}

export function createList(boardId: number, title: string): ListRow {
  const transaction = db.transaction(() => {
    const position = (maxListPositionStmt.get(boardId) ?? 0) + 1;
    const { lastInsertRowid } = insertListStmt.run(boardId, title, position);
    const row = db
      .prepare<[number], ListRow>('SELECT * FROM lists WHERE id = ?')
      .get(Number(lastInsertRowid));
    if (row === undefined) {
      throw new Error('Failed to create list');
    }
    return row;
  });
  return transaction();
}

export function createCard(listId: number, title: string, description: string): CardRow {
  const transaction = db.transaction(() => {
    const position = (maxCardPositionStmt.get(listId) ?? 0) + 1;
    const { lastInsertRowid } = insertCardStmt.run(listId, title, description, position);
    const row = db
      .prepare<[number], CardRow>('SELECT * FROM cards WHERE id = ?')
      .get(Number(lastInsertRowid));
    if (row === undefined) {
      throw new Error('Failed to create card');
    }
    return row;
  });
  return transaction();
}

export function getCard(cardId: number): CardRow | undefined {
  return findCardStmt.get(cardId);
}

export function getList(listId: number): ListRow | undefined {
  return findListStmt.get(listId);
}

export interface BoardPayload {
  id: number;
  title: string;
  role: 'owner' | 'member';
  lists: Array<{ id: number; title: string; cards: CardRow[] }>;
  members: MemberRow[];
}

export function buildBoardPayload(boardId: number, userId: number): BoardPayload {
  const board = getBoard(boardId);
  if (board === undefined) {
    throw new Error('Board not found');
  }
  const role = getBoardRole(boardId, userId);
  if (role === undefined) {
    throw new Error('Not a board member');
  }
  const lists = listListsStmt.all(boardId);
  const cards = listCardsForBoardStmt.all(boardId);
  return {
    id: board.id,
    title: board.title,
    role,
    lists: lists.map((list) => ({
      id: list.id,
      title: list.title,
      cards: cards.filter((card) => card.list_id === list.id),
    })),
    members: listBoardMembers(boardId),
  };
}

const updateCardPositionStmt = db.prepare<[number, number, number]>(
  'UPDATE cards SET position = ?, list_id = ? WHERE id = ?'
);
const updateListPositionStmt = db.prepare<[number, number]>(
  'UPDATE lists SET position = ? WHERE id = ?'
);

export function renumberCards(listId: number, orderedCardIds: number[]): void {
  const transaction = db.transaction(() => {
    orderedCardIds.forEach((cardId, index) => {
      updateCardPositionStmt.run(index + 1, listId, cardId);
    });
  });
  transaction();
}

export function renumberLists(orderedListIds: number[]): void {
  const transaction = db.transaction(() => {
    orderedListIds.forEach((listId, index) => {
      updateListPositionStmt.run(index + 1, listId);
    });
  });
  transaction();
}