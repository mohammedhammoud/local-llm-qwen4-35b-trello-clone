export interface User {
  id: number;
  name: string;
  email: string;
}

export interface BoardSummary {
  id: number;
  title: string;
  role: 'owner' | 'member';
}

export interface Card {
  id: number;
  list_id: number;
  title: string;
  description: string;
  position: number;
}

export interface BoardList {
  id: number;
  title: string;
  cards: Card[];
}

export interface Member {
  id: number;
  name: string;
  email: string;
  role: 'owner' | 'member';
}

export interface BoardDetail {
  id: number;
  title: string;
  role: 'owner' | 'member';
  lists: BoardList[];
  members: Member[];
}

export interface AuthResponse {
  token: string;
  user: User;
}