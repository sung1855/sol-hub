// src/lib/validators/solutionTeam.ts
// 솔루션 담당 팀원 추가 입력 검증
import { z } from "zod";

export const teamMemberCreateSchema = z.object({
  // 추가할 AdminUser의 id
  adminUserId: z.string().min(1, "사용자를 선택하세요."),
});

export type TeamMemberCreateInput = z.infer<typeof teamMemberCreateSchema>;
