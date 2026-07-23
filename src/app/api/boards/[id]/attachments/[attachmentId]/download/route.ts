// src/app/api/boards/[id]/attachments/[attachmentId]/download/route.ts
// GET — 게시판 첨부파일 다운로드 (스태프 전용). 원본 파일명으로 Content-Disposition 강제.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { getImageStorage } from "@/lib/storage";
import { logger } from "@/lib/logger";

// storage.read(fs) 사용 — Node.js 런타임
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(_req: NextRequest, { params }: RouteContext) {
  // 게시판은 스태프 전용 — 항상 인증 필요
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  try {
    const { id, attachmentId } = await params;

    const attachment = await prisma.boardAttachment.findFirst({
      where: { id: attachmentId, boardPostId: id },
    });
    if (!attachment) {
      return NextResponse.json(
        { error: { code: "not_found", message: "첨부파일을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    let buffer: Buffer;
    try {
      buffer = await getImageStorage().read(attachment.key);
    } catch (err) {
      logger.error({ err, op: "boardAttachment.read", key: attachment.key }, "게시판 첨부 읽기 실패");
      return NextResponse.json(
        { error: { code: "not_found", message: "파일을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    // Content-Disposition — 유니코드 파일명(RFC 5987) + ASCII 폴백 (헤더 인젝션 방지 위해 정제)
    const safeName = attachment.filename.replace(/[\r\n"]/g, "_");
    const asciiFallback = safeName.replace(/[^\x20-\x7E]/g, "_");
    const dispositionType =
      attachment.mime === "application/pdf" ? "inline" : "attachment";
    const disposition = `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(
      attachment.filename
    )}`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": attachment.mime,
        "Content-Disposition": disposition,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    logger.error({ err, op: "boardAttachment.download" }, "게시판 첨부 다운로드 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
