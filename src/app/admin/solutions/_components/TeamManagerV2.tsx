"use client";
// src/app/admin/solutions/_components/TeamManagerV2.tsx
// 솔루션 담당 팀 관리 — 팀원으로 추가된 사용자는 해당 솔루션 편집 권한을 얻음.
// 추가/삭제는 최초 등록자 또는 SUPERADMIN/ADMIN(canManage)만. 그 외(팀원)는 읽기 전용.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, UserPlus, Trash2, Search, X } from "lucide-react";
import { withBase } from "@/lib/basePath";

export interface TeamMemberItem {
  id: string; // SolutionTeamMember.id
  adminUser: {
    id: string;
    name: string | null;
    email: string;
    department: string | null;
    position: string | null;
  };
}

interface DirectoryUser {
  id: string;
  name: string | null;
  email: string;
  department: string | null;
  position: string | null;
}

interface Props {
  solutionSlug: string;
  initialMembers: TeamMemberItem[];
  /** 팀 구성 변경 가능 여부 (등록자 또는 SUPERADMIN/ADMIN) */
  canManage: boolean;
}

// 표시 보조 — 이름(없으면 이메일) / 부서·직책 라인
function displayName(u: { name: string | null; email: string }): string {
  return u.name?.trim() || u.email;
}
function metaLine(u: { department: string | null; position: string | null }): string {
  return [u.position, u.department].filter(Boolean).join(" · ");
}

export function TeamManagerV2({ solutionSlug, initialMembers, canManage }: Props) {
  const router = useRouter();
  const [members, setMembers] = useState<TeamMemberItem[]>(initialMembers);
  const [error, setError] = useState<string | null>(null);

  // 피커 상태
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DirectoryUser[]>([]);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // 이미 추가된 사용자 id — 검색 결과에서 제외
  const addedIds = new Set(members.map((m) => m.adminUser.id));

  // 디렉터리 검색 (debounce 250ms)
  useEffect(() => {
    if (!pickerOpen) return;
    const q = query.trim();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          withBase(`/api/admins/directory?q=${encodeURIComponent(q)}`)
        );
        if (res.ok) {
          const json = await res.json();
          setResults(json.data ?? []);
        }
      } catch {
        // 검색 실패는 무시 (조용히)
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, pickerOpen]);

  // 피커 열릴 때 입력 포커스
  useEffect(() => {
    if (pickerOpen) searchRef.current?.focus();
  }, [pickerOpen]);

  async function addMember(adminUserId: string) {
    setError(null);
    try {
      const res = await fetch(withBase(`/api/solutions/${solutionSlug}/team`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUserId }),
      });
      if (res.ok || res.status === 201) {
        const json = await res.json();
        setMembers((prev) => [...prev, json.data as TeamMemberItem]);
        setQuery("");
        setResults([]);
        router.refresh();
        return;
      }
      if (res.status === 409) {
        setError("이미 추가된 팀원입니다.");
        return;
      }
      if (res.status === 403) {
        setError("팀원을 추가할 권한이 없습니다.");
        return;
      }
      setError("추가에 실패했습니다. 잠시 후 다시 시도하세요.");
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    }
  }

  async function removeMember(memberId: string) {
    setError(null);
    const prev = members;
    setMembers((m) => m.filter((x) => x.id !== memberId)); // 낙관적 제거
    try {
      const res = await fetch(
        withBase(`/api/solutions/${solutionSlug}/team/${memberId}`),
        { method: "DELETE" }
      );
      if (res.ok || res.status === 204) {
        router.refresh();
        return;
      }
      setMembers(prev); // 롤백
      setError("삭제에 실패했습니다. 잠시 후 다시 시도하세요.");
    } catch {
      setMembers(prev);
      setError("네트워크 오류가 발생했습니다.");
    }
  }

  const cardCls =
    "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
  const cardHeaderCls =
    "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";

  return (
    <section className={cardCls}>
      {/* 헤더 — 제목 + (관리 가능 시) 팀원 추가 버튼 */}
      <div className={`${cardHeaderCls} flex justify-between items-center`}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Users size={18} className="text-indigo-500" aria-hidden="true" />
          팀원
        </h2>
        {canManage && (
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-card border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/40 shadow-sm flex items-center gap-1 cursor-pointer"
          >
            {pickerOpen ? (
              <>
                <X size={16} aria-hidden="true" /> 닫기
              </>
            ) : (
              <>
                <UserPlus size={16} aria-hidden="true" /> 팀원 추가
              </>
            )}
          </button>
        )}
      </div>

      <div className="p-6 space-y-3">
        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        {/* 팀원 추가 피커 */}
        {canManage && pickerOpen && (
          <div className="rounded-lg border border-slate-300 dark:border-slate-600 p-3 space-y-2">
            <div className="flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1.5">
              <Search size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이름·이메일·부서로 검색"
                aria-label="팀원 검색"
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
            <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {searching && (
                <li className="py-2 text-sm text-muted-foreground">검색 중...</li>
              )}
              {!searching &&
                results.filter((u) => !addedIds.has(u.id)).length === 0 && (
                  <li className="py-2 text-sm text-muted-foreground">
                    검색 결과가 없습니다.
                  </li>
                )}
              {results
                .filter((u) => !addedIds.has(u.id))
                .map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => addMember(u.id)}
                      className="w-full text-left flex items-center justify-between gap-3 py-2 px-1 hover:bg-slate-50 dark:hover:bg-slate-900/40 rounded cursor-pointer"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                          {displayName(u)}
                        </span>
                        <span className="block text-xs text-muted-foreground truncate">
                          {[metaLine(u), u.email].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <UserPlus
                        size={16}
                        className="shrink-0 text-indigo-500"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        )}

        {/* 현재 팀원 목록 */}
        {members.length === 0 ? (
          <p className="text-base text-muted-foreground text-center py-6">
            {canManage
              ? "담당 팀원이 없습니다. 우측 상단 ‘팀원 추가’로 등록하세요."
              : "담당 팀원이 없습니다."}
          </p>
        ) : (
          members.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-300 dark:border-slate-600 rounded-lg group"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300 text-xs font-bold">
                {(m.adminUser.name?.trim() || m.adminUser.email)
                  .replace(/[^A-Za-z0-9가-힣]/g, "")
                  .slice(-2)
                  .toUpperCase() || "??"}
              </span>
              <div className="flex-1 min-w-0">
                <p className="truncate text-base font-medium text-slate-800 dark:text-slate-200">
                  {displayName(m.adminUser)}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {[metaLine(m.adminUser), m.adminUser.email]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => removeMember(m.id)}
                  aria-label={`${displayName(m.adminUser)} 팀원 제거`}
                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
