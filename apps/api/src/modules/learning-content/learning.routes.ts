import { Router, type Response } from "express";
import {
  createDiagramSchema,
  createNoteSchema,
  generateLessonSchema,
  updateDiagramSchema,
  updateNoteSchema,
  updateProgressSchema,
  updateTopicSchema,
  type CreateDiagramInput,
  type CreateNoteInput,
  type GenerateLessonInput,
  type UpdateDiagramInput,
  type UpdateNoteInput,
  type UpdateProgressInput,
  type UpdateTopicInput,
} from "@axiara/shared";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { sendSuccess } from "../../lib/response.js";
import {
  generateTopicLesson,
  getTopicWorkspace,
  listTopicContentVersions,
  renameTopic,
} from "./learning-content.service.js";
import {
  createDiagram,
  createNote,
  deleteDiagram,
  deleteNote,
  listTopicNotes,
  updateDiagram,
  updateNote,
} from "../notes-diagrams/notes-diagrams.service.js";
import { updateTopicProgress } from "../progress/progress.service.js";

export const topicsRouter = Router();
topicsRouter.use(requireAuth);

topicsRouter.get(
  "/:topicId",
  async (req: AuthenticatedRequest, res: Response) => {
    const workspace = await getTopicWorkspace(
      req.authUser!.id,
      String(req.params.topicId),
    );
    sendSuccess(res, workspace, 200);
  },
);

topicsRouter.patch(
  "/:topicId",
  validateBody(updateTopicSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as UpdateTopicInput;
    const topic = await renameTopic(
      req.authUser!.id,
      String(req.params.topicId),
      body.title,
    );
    sendSuccess(res, { topic }, 200);
  },
);

topicsRouter.get(
  "/:topicId/content",
  async (req: AuthenticatedRequest, res: Response) => {
    const versions = await listTopicContentVersions(
      req.authUser!.id,
      String(req.params.topicId),
    );
    sendSuccess(res, { versions }, 200);
  },
);

topicsRouter.post(
  "/:topicId/generate-lesson",
  validateBody(generateLessonSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as GenerateLessonInput;
    const content = await generateTopicLesson(
      req.authUser!.id,
      String(req.params.topicId),
      body.depth,
    );
    sendSuccess(res, { content }, 201);
  },
);

topicsRouter.get(
  "/:topicId/notes",
  async (req: AuthenticatedRequest, res: Response) => {
    const notes = await listTopicNotes(
      req.authUser!.id,
      String(req.params.topicId),
    );
    sendSuccess(res, { notes }, 200);
  },
);

topicsRouter.post(
  "/:topicId/notes",
  validateBody(createNoteSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as CreateNoteInput;
    const note = await createNote(
      req.authUser!.id,
      String(req.params.topicId),
      body,
    );
    sendSuccess(res, { note }, 201);
  },
);

topicsRouter.post(
  "/:topicId/diagrams",
  validateBody(createDiagramSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as CreateDiagramInput;
    const diagram = await createDiagram(
      req.authUser!.id,
      String(req.params.topicId),
      body,
    );
    sendSuccess(res, { diagram }, 201);
  },
);

topicsRouter.patch(
  "/:topicId/progress",
  validateBody(updateProgressSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as UpdateProgressInput;
    const progress = await updateTopicProgress(
      req.authUser!.id,
      String(req.params.topicId),
      body.status,
    );
    sendSuccess(res, { progress }, 200);
  },
);

export const notesRouter = Router();
notesRouter.use(requireAuth);

notesRouter.patch(
  "/:noteId",
  validateBody(updateNoteSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as UpdateNoteInput;
    const note = await updateNote(
      req.authUser!.id,
      String(req.params.noteId),
      body,
    );
    sendSuccess(res, { note }, 200);
  },
);

notesRouter.delete(
  "/:noteId",
  async (req: AuthenticatedRequest, res: Response) => {
    const result = await deleteNote(
      req.authUser!.id,
      String(req.params.noteId),
    );
    sendSuccess(res, result, 200);
  },
);

export const diagramsRouter = Router();
diagramsRouter.use(requireAuth);

diagramsRouter.patch(
  "/:diagramId",
  validateBody(updateDiagramSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as UpdateDiagramInput;
    const diagram = await updateDiagram(
      req.authUser!.id,
      String(req.params.diagramId),
      body,
    );
    sendSuccess(res, { diagram }, 200);
  },
);

diagramsRouter.delete(
  "/:diagramId",
  async (req: AuthenticatedRequest, res: Response) => {
    const result = await deleteDiagram(
      req.authUser!.id,
      String(req.params.diagramId),
    );
    sendSuccess(res, result, 200);
  },
);
