import type { Response } from "express";
import type {
  ListDocumentsQuery,
  RenameDocumentInput,
  StartProcessingInput,
  UpdateOutlineInput,
} from "@recallx/shared";
import { BadRequestError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import type { AuthenticatedRequest } from "../../middleware/auth.js";
import {
  createDocumentFromUpload,
  deleteDocument,
  enqueueDocumentProcessing,
  getDocumentDetail,
  getProcessingStatus,
  listUserDocuments,
  renameDocument,
} from "./documents.service.js";
import {
  getDocumentOutline,
  updateDocumentOutline,
} from "../chapters-topics/outline.service.js";

export async function uploadDocumentController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const file = req.file;
  if (!file) {
    throw new BadRequestError("Please attach a PDF file under the 'file' field.");
  }

  const customTitle =
    typeof req.body?.title === "string" ? req.body.title : undefined;

  const doc = await createDocumentFromUpload({
    userId: req.authUser!.id,
    fileBuffer: file.buffer,
    originalFilename: file.originalname,
    mimeType: file.mimetype,
    customTitle,
  });

  sendSuccess(res, { document: doc }, 201);
}

export async function listDocumentsController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const query = (res.locals.validatedQuery ?? {}) as ListDocumentsQuery;
  const result = await listUserDocuments(req.authUser!.id, query);
  sendSuccess(res, { documents: result.items }, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
  });
}

export async function getDocumentController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const doc = await getDocumentDetail(req.authUser!.id, String(req.params.documentId));
  sendSuccess(res, { document: doc }, 200);
}

export async function renameDocumentController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const body = req.body as RenameDocumentInput;
  const doc = await renameDocument(
    req.authUser!.id,
    String(req.params.documentId),
    body.title,
  );
  sendSuccess(res, { document: doc }, 200);
}

export async function deleteDocumentController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const result = await deleteDocument(
    req.authUser!.id,
    String(req.params.documentId),
  );
  sendSuccess(res, result, 200);
}

export async function processDocumentController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const body = (req.body ?? {}) as StartProcessingInput;
  const status = await enqueueDocumentProcessing(
    req.authUser!.id,
    String(req.params.documentId),
    body,
  );
  sendSuccess(res, status, 202);
}

export async function processingStatusController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const status = await getProcessingStatus(
    req.authUser!.id,
    String(req.params.documentId),
  );
  sendSuccess(res, status, 200);
}

export async function getOutlineController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const outline = await getDocumentOutline(
    req.authUser!.id,
    String(req.params.documentId),
  );
  sendSuccess(res, outline, 200);
}

export async function updateOutlineController(
  req: AuthenticatedRequest,
  res: Response,
): Promise<void> {
  const body = req.body as UpdateOutlineInput;
  const outline = await updateDocumentOutline(
    req.authUser!.id,
    String(req.params.documentId),
    body,
  );
  sendSuccess(res, outline, 200);
}
