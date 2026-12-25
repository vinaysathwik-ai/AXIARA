import { Router } from "express";
import multer from "multer";
import {
  listDocumentsQuerySchema,
  renameDocumentSchema,
  startProcessingSchema,
  updateOutlineSchema,
} from "@axiara/shared";
import { env } from "../../config/env.js";
import { BadRequestError } from "../../lib/errors.js";
import { requireAuth } from "../../middleware/auth.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import {
  deleteDocumentController,
  getDocumentController,
  getOutlineController,
  listDocumentsController,
  processDocumentController,
  processingStatusController,
  renameDocumentController,
  updateOutlineController,
  uploadDocumentController,
} from "./documents.controller.js";
import { getDocumentProgressRollup } from "../learning-content/learning-content.service.js";
import type { AuthenticatedRequest } from "../../middleware/auth.js";
import { sendSuccess } from "../../lib/response.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_PDF_UPLOAD_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfExt = file.originalname.toLowerCase().endsWith(".pdf");
    const isPdfMime =
      file.mimetype === "application/pdf" ||
      file.mimetype === "application/octet-stream";
    if (!isPdfExt && !isPdfMime) {
      cb(new BadRequestError("Only PDF files (.pdf) can be uploaded."));
      return;
    }
    cb(null, true);
  },
});

export const documentsRouter = Router();

documentsRouter.use(requireAuth);

documentsRouter.post("/", upload.single("file"), uploadDocumentController);
documentsRouter.get(
  "/",
  validateQuery(listDocumentsQuerySchema),
  listDocumentsController,
);
documentsRouter.get("/:documentId", getDocumentController);
documentsRouter.patch(
  "/:documentId",
  validateBody(renameDocumentSchema),
  renameDocumentController,
);
documentsRouter.delete("/:documentId", deleteDocumentController);

documentsRouter.post(
  "/:documentId/process",
  validateBody(startProcessingSchema),
  processDocumentController,
);
documentsRouter.get(
  "/:documentId/processing-status",
  processingStatusController,
);
documentsRouter.get("/:documentId/outline", getOutlineController);
documentsRouter.patch(
  "/:documentId/outline",
  validateBody(updateOutlineSchema),
  updateOutlineController,
);
documentsRouter.get(
  "/:documentId/progress",
  async (req: AuthenticatedRequest, res) => {
    const progress = await getDocumentProgressRollup(
      req.authUser!.id,
      String(req.params.documentId),
    );
    sendSuccess(res, progress, 200);
  },
);
