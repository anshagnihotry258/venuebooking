import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Organization } from "@/lib/data";

export type SessionInfo = {
  userId: string;
  username: string;
  organization: Organization | null;
  isAdmin: boolean;
};

export function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: async (): Promise<SessionInfo | null> => {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;
      if (!user) return null;

      const fetchOrg = async () => {
        const res = await supabase
          .from("organizations")
          .select("id,name,abbreviation,category,is_blacklisted,blacklist_reason,blacklisted_at")
          .eq("auth_user_id", user.id)
          .maybeSingle();
        if (!res.error) return res.data;
        // Fallback if blacklist columns migration hasn't been run in Supabase yet
        const fallback = await supabase
          .from("organizations")
          .select("id,name,abbreviation,category")
          .eq("auth_user_id", user.id)
          .maybeSingle();
        return fallback.data;
      };

      const [org, { data: roles }] = await Promise.all([
        fetchOrg(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);

      const isAdmin = (roles ?? []).some((r) => r.role === "admin");
      const username =
        (user.user_metadata?.["username"] as string | undefined) ??
        (org as Organization | null)?.abbreviation ??
        (isAdmin ? "ADMIN" : (user.email ?? "").split("@")[0]?.toUpperCase() ?? "USER");

      return {
        userId: user.id,
        username,
        organization: (org as Organization | null) ?? null,
        isAdmin,
      };
    },
    staleTime: 60 * 1000,
  });
}
