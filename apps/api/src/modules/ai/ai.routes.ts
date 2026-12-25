import { Router, type Response } from "express";
import {
  aiAskSchema,
  aiEvaluateSchema,
  ttsRequestSchema,
  type AIAskInput,
  type AIAskResultDTO,
  type AIEvaluateInput,
  type AIEvaluateResultDTO,
  type TTSRequestInput,
} from "@axiara/shared";
import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import { requireAuth, type AuthenticatedRequest } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { getOwnedTopicOrThrow } from "../learning-content/learning-content.service.js";
import { retrieveRelevantPages } from "./retrieval.service.js";
import { askTutorWithSarvam } from "./tutor.service.js";
import { evaluateLearnerAnswerWithSarvam } from "./feedback.service.js";
import { synthesizeSpeechWithBulbul } from "./tts.service.js";

export const aiRouter = Router();
aiRouter.use(requireAuth);

aiRouter.post(
  "/ask",
  validateBody(aiAskSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as AIAskInput;
    const userId = req.authUser!.id;

    const doc = await prisma.document.findFirst({
      where: { id: body.documentId, userId, deletedAt: null },
      select: { id: true, title: true },
    });
    if (!doc) {
      throw new NotFoundError("Document not found.");
    }

    let topicTitle: string | undefined;
    let preferredPages: number[] = [];
    if (body.topicId) {
      const topic = await prisma.topic.findFirst({
        where: { id: body.topicId, documentId: doc.id },
        select: { title: true, sourcePages: true },
      });
      if (topic) {
        topicTitle = topic.title;
        preferredPages = topic.sourcePages;
      }
    }

    const pages = await retrieveRelevantPages({
      documentId: doc.id,
      queryText: `${topicTitle ?? ""} ${body.question}`,
      preferredPages,
      maxPages: 6,
    });

    const startedAt = Date.now();
    try {
      const aiRes = await askTutorWithSarvam({
        documentTitle: doc.title,
        topicTitle,
        question: body.question,
        mode: body.mode,
        pages,
      });

      await prisma.aIInteraction.create({
        data: {
          userId,
          documentId: doc.id,
          topicId: body.topicId ?? null,
          operation:
            body.mode === "DOCUMENT_ONLY" ? "QA_DOC_ONLY" : "QA_EXPANDED",
          mode: body.mode,
          model: aiRes.model,
          promptVersion: aiRes.promptVersion,
          latencyMs: aiRes.latencyMs,
          tokenUsageJson: aiRes.usage
            ? JSON.parse(JSON.stringify(aiRes.usage))
            : undefined,
          status: "SUCCEEDED",
        },
      });

      const payload: AIAskResultDTO = {
        mode: body.mode,
        question: body.question,
        result: aiRes.result,
        model: aiRes.model,
        promptVersion: aiRes.promptVersion,
        latencyMs: aiRes.latencyMs,
      };
      sendSuccess(res, payload, 200);
    } catch (err) {
      await prisma.aIInteraction
        .create({
          data: {
            userId,
            documentId: doc.id,
            topicId: body.topicId ?? null,
            operation:
              body.mode === "DOCUMENT_ONLY" ? "QA_DOC_ONLY" : "QA_EXPANDED",
            mode: body.mode,
            latencyMs: Date.now() - startedAt,
            status: "FAILED",
            errorCode:
              err && typeof err === "object" && "code" in err
                ? String((err as { code: unknown }).code)
                : "QA_ERROR",
          },
        })
        .catch(() => {});
      throw err;
    }
  },
);

aiRouter.post(
  "/evaluate",
  validateBody(aiEvaluateSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as AIEvaluateInput;
    const userId = req.authUser!.id;
    const topic = await getOwnedTopicOrThrow(userId, body.topicId);

    const pages = await retrieveRelevantPages({
      documentId: topic.documentId,
      queryText: `${topic.chapter.title} ${topic.title} ${body.userAnswer.slice(0, 300)}`,
      preferredPages: topic.sourcePages,
      maxPages: 5,
    });

    const startedAt = Date.now();
    try {
      const evalRes = await evaluateLearnerAnswerWithSarvam({
        documentTitle: topic.document.title,
        topicTitle: topic.title,
        kind: body.kind,
        userAnswer: body.userAnswer,
        pages,
      });

      await prisma.aIInteraction.create({
        data: {
          userId,
          documentId: topic.documentId,
          topicId: topic.id,
          operation: "LEARNING_FEEDBACK",
          mode: body.kind,
          model: evalRes.model,
          promptVersion: evalRes.promptVersion,
          latencyMs: evalRes.latencyMs,
          tokenUsageJson: evalRes.usage
            ? JSON.parse(JSON.stringify(evalRes.usage))
            : undefined,
          status: "SUCCEEDED",
        },
      });

      const payload: AIEvaluateResultDTO = {
        topicId: topic.id,
        kind: body.kind,
        feedback: evalRes.feedback,
        model: evalRes.model,
        promptVersion: evalRes.promptVersion,
        latencyMs: evalRes.latencyMs,
      };
      sendSuccess(res, payload, 200);
    } catch (err) {
      await prisma.aIInteraction
        .create({
          data: {
            userId,
            documentId: topic.documentId,
            topicId: topic.id,
            operation: "LEARNING_FEEDBACK",
            mode: body.kind,
            latencyMs: Date.now() - startedAt,
            status: "FAILED",
            errorCode:
              err && typeof err === "object" && "code" in err
                ? String((err as { code: unknown }).code)
                : "FEEDBACK_ERROR",
          },
        })
        .catch(() => {});
      throw err;
    }
  },
);

aiRouter.post(
  "/tts",
  validateBody(ttsRequestSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as TTSRequestInput;
    const userId = req.authUser!.id;
    const startedAt = Date.now();
    try {
      const audio = await synthesizeSpeechWithBulbul(body);
      await prisma.aIInteraction
        .create({
          data: {
            userId,
            operation: "TTS_EXPLANATION",
            mode: body.languageCode,
            model: audio.model,
            promptVersion: "bulbul-rest-v1",
            latencyMs: Date.now() - startedAt,
            status: "SUCCEEDED",
          },
        })
        .catch(() => {});
      sendSuccess(res, audio, 200);
    } catch (err) {
      await prisma.aIInteraction
        .create({
          data: {
            userId,
            operation: "TTS_EXPLANATION",
            mode: body.languageCode,
            latencyMs: Date.now() - startedAt,
            status: "FAILED",
            errorCode:
              err && typeof err === "object" && "code" in err
                ? String((err as { code: unknown }).code)
                : "TTS_ERROR",
          },
        })
        .catch(() => {});
      throw err;
    }
  },
);
