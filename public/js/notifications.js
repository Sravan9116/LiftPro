/**
 * LAVISH Realtime Notifications Module
 */
(function (global) {
    let channel = null;

    async function init(user, onUpdate) {
        if (!user || !user.user_id) return;

        async function fetchList() {
            try {
                const res = await global.LavishAPI.get("/api/notifications");
                if (typeof onUpdate === "function") {
                    onUpdate(res.notifications || []);
                }
            } catch (err) {
                console.warn("Notifications fetch skipped:", err.message);
            }
        }

        await fetchList();

        // Subscribe to Supabase Realtime for live notifications
        const client = await global.LavishSupabase.getClient();
        if (client && !channel) {
            channel = client
                .channel(`lavish-notifs-${user.user_id}`)
                .on(
                    "postgres_changes",
                    {
                        event: "INSERT",
                        schema: "public",
                        table: "notifications",
                        filter: `user_id=eq.${user.user_id}`
                    },
                    (payload) => {
                        if (global.LavishUI && typeof global.LavishUI.toast === "function" && payload.new) {
                            global.LavishUI.toast(`${payload.new.title}: ${payload.new.message}`, "info");
                        }
                        fetchList();
                    }
                )
                .subscribe();
        }
    }

    async function markRead(notificationId) {
        return global.LavishAPI.patch(`/api/notifications/${notificationId}/read`, {});
    }

    async function markAllRead() {
        return global.LavishAPI.patch("/api/notifications/read-all", {});
    }

    global.LavishNotifications = {
        init,
        markRead,
        markAllRead
    };
})(window);
