// src/app/api/solutions/[slug]/attachments/[attachmentId]/download/route.ts
// GET — 첨부파일 다운로드 (ADR-0021). 원본 파일명으로 Content-Disposition 강제.
// 공개 솔루션은 누구나, 비공개는 관리자만.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { getImageStorage } from "@/lib/storage";
import { logger } from "@/lib/logger";

// storage.read(fs) 사용 — Node.js 런타임
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ slug: string; attachmentId: string }> };

export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const { slug, attachmentId } = await params;

    const attachment = await prisma.solutionAttachment.findFirst({
      where: { id: attachmentId, solution: { slug } },
      include: { solution: { select: { published: true } } },
    });
    if (!attachment) {
      return NextResponse.json(
        { error: { code: "not_found", message: "첨부파일을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    // 비공개 솔루션의 첨부는 관리자만 다운로드 가능
    if (!attachment.solution.published) {
      const session = await auth();
      if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
        return NextResponse.json(
          { error: { code: "unauthorized", message: "인증이 필요합니다." } },
          { status: 401 }
        );
      }
    }

    let buffer: Buffer;
    try {
      buffer = await getImageStorage().read(attachment.key);
    } catch (err) {
      logger.error({ err, op: "attachment.read", key: attachment.key }, "첨부 파일 읽기 실패");
      return NextResponse.json(
        { error: { code: "not_found", message: "파일을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    // Content-Disposition — 유니코드 파일명(RFC 5987) + ASCII 폴백 (헤더 인젝션 방지 위해 정제)
    // PDF는 inline → 브라우저 내장 뷰어로 즉시 표시. 그 외는 attachment(다운로드).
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
    logger.error({ err, op: "attachment.download" }, "첨부 다운로드 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
