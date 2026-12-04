# Local LLM Test: Trello Clone

An experiment to see how far a local coding agent can go from a single prompt. This time the task was to build a Trello clone with a React interface, a Node.js API, and SQLite persistence.

## Prompt

```text
Build a fully functional Trello clone from scratch using a pnpm monorepo, React, Node.js, TypeScript (strict mode), and SQLite.

Users should be able to register, log in, create boards, manage lists, and create, edit, delete, reorder, and drag-and-drop cards between lists.

Implement authentication, authorization, and data persistence. Make the UI modern, polished, and responsive.

Choose the remaining libraries and architecture yourself. No mock data, placeholders, or incomplete features.

Skip automated tests, linting, formatting configuration, CI/CD, and unnecessary documentation. Ensure the application builds and runs successfully.

Make decisions independently without asking for confirmation.
```

## Session Stats

These numbers cover the original build turn only, not the later port change.

- **Model:** `qwen4:35b-a3b-q4_K_M`
- **Elapsed time:** 5 minutes 30 seconds
- **User messages:** 1
- **Assistant messages:** 42
- **Tool calls:** 62
- **Tool results:** 62
- **Total messages:** 105
- **Input tokens:** 58,922
- **Cached input tokens:** 1,757,372
- **Output tokens:** 53,648
- **Total tokens:** 1,869,942, including cached input

## Result

The agent built a pnpm workspace with a React and Vite client in `web/` and an Express and SQLite API in `server/`. The app supports registration, login, board membership, list management, and card editing and movement. Both packages use strict TypeScript.

The production build passed. API smoke checks covered registration, login, board permissions, list reordering, and moving cards between lists. The agent also verified that the production server served the client and that the Vite proxy reached the API in development.

## Screenshots

![A board with Backlog, Todo, and Done lists filled with cards](screenshots/board-with-cards.png)

<details>
<summary>More screenshots</summary>

### Log in

![Log in form](screenshots/login.png)

### Create an account

![Registration form with the email address redacted](screenshots/register.png)

### Create your first board

![Boards page before a board has been created](screenshots/no-boards.png)

### Open a new board

![Empty board with an option to add a list](screenshots/empty-board.png)

### My boards

![Boards page showing the Work board](screenshots/my-boards.png)

</details>

## Why This Is Interesting

The run was more than code generation. The agent installed dependencies, fixed TypeScript errors, diagnosed a missing SQLite native binding, and checked that the app ran. The session log shows how quickly context adds up during that loop: most of the 1.87 million tokens were cached input, while the model generated about 54,000 output tokens.

## Run Locally

With Node.js and pnpm 10 installed:

```bash
pnpm install
pnpm dev
```

Open <http://localhost:5173>. Vite forwards API requests to port `4004`.

### Build and Run

```bash
pnpm build
pnpm start
```

Open <http://localhost:4004>. The server serves both the app and the API. SQLite writes to `data/trello.db` when started from the repository root.
