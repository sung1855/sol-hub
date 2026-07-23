// prisma/importEmployees.ts
// 직원 CSV(prisma/data/employees.csv)를 AdminUser로 일괄 등록(멱등).
// - 이메일 기준 dedup. 중복(동일 직원 다중 부서)은 부서를 " / "로 결합, 이름/직책은 첫 행 사용.
// - create: role=EDITOR + 공통 초기 비밀번호. update: 이름/부서/직책만 갱신(비번·역할 보존).
// 실행: npx dotenv -e .env.local -- tsx prisma/importEmployees.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

// 공통 초기 비밀번호 — 첫 로그인 후 본인 변경 전제 (정책상 약함)
const INITIAL_PASSWORD = "solideo1!";

interface Row {
  name: string;
  email: string;
  position: string;
  departments: string[];
}

function parseCsv(): Map<string, Row> {
  const file = path.join(process.cwd(), "prisma", "data", "employees.csv");
  // BOM 제거 후 줄 단위 분리
  const text = readFileSync(file, "utf8").replace(/^﻿/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  // 헤더(이름,이메일,직책,부서) 제거
  lines.shift();

  // 이메일 기준 dedup
  const byEmail = new Map<string, Row>();
  for (const line of lines) {
    const cols = line.split(",");
    if (cols.length < 4) continue;
    const name = cols[0].trim();
    const email = cols[1].trim().toLowerCase();
    const position = cols[2].trim();
    const department = cols[3].trim();
    if (!email) continue;

    const existing = byEmail.get(email);
    if (existing) {
      // 다중 부서 결합 (중복 제거)
      if (department && !existing.departments.includes(department)) {
        existing.departments.push(department);
      }
    } else {
      byEmail.set(email, {
        name,
        email,
        position,
        departments: department ? [department] : [],
      });
    }
  }
  return byEmail;
}

async function main() {
  const rows = parseCsv();
  // 공통 비번 해시 1회만 계산 후 재사용 (동일 비번이므로 충분)
  const passwordHash = await bcrypt.hash(INITIAL_PASSWORD, 12);

  let created = 0;
  let updated = 0;
  for (const row of rows.values()) {
    const department = row.departments.join(" / ") || null;
    const name = row.name || null;
    const position = row.position || null;

    // 존재 여부 확인 — create/update 카운트 + update 시 비번/역할 보존
    const exists = await prisma.adminUser.findUnique({
      where: { email: row.email },
      select: { id: true },
    });

    await prisma.adminUser.upsert({
      where: { email: row.email },
      update: { name, department, position },
      create: {
        email: row.email,
        name,
        department,
        position,
        role: "EDITOR",
        passwordHash,
        // 초기 비밀번호 부여 — 로그인 시 변경 강제
        mustChangePassword: true,
      },
    });

    if (exists) updated++;
    else created++;
  }

  console.log(
    `직원 임포트 완료 — CSV 고유 이메일 ${rows.size}명 / 신규 ${created} · 갱신 ${updated}`
  );
  // 다중 부서 결합 샘플 출력 (검증용)
  const samples = ["ykh@solideos.com", "knight2102@solideos.com"];
  for (const email of samples) {
    const u = await prisma.adminUser.findUnique({
      where: { email },
      select: { name: true, position: true, department: true, role: true },
    });
    if (u) console.log(`  샘플 ${email}:`, u);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
