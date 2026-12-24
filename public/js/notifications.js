/**
 * LAVISH Realtime Notifications & Live Dashboard Subscriptions Module
 */
(function (global) {
    let notifChannel = null;
    const activeChannels = new Map();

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

        const client = await global.LavishSupabase.getClient();
        if (client && !notifChannel) {
            notifChannel = client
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
            activeChannels.set("notifications", notifChannel);
        }
    }

    async function subscribeTables(channelKey, listeners = [], onChange) {
        const client = await global.LavishSupabase.getClient();
        if (!client || !listeners.length || activeChannels.has(channelKey)) return null;

        let debounceTimer = null;
        const trigger = (table, payload) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                if (typeof onChange === "function") {
                    onChange(table, payload);
                }
            }, 350);
        };

        let ch = client.channel(channelKey);
        for (const item of listeners) {
            const cfg = {
                event: item.event || "*",
                schema: "public",
                table: item.table
            };
            if (item.filter) cfg.filter = item.filter;
            ch = ch.on("postgres_changes", cfg, (payload) => trigger(item.table, payload));
        }

        ch.subscribe();
        activeChannels.set(channelKey, ch);
        return ch;
    }

    async function cleanup() {
        const client = await global.LavishSupabase.getClient().catch(() => null);
        for (const ch of activeChannels.values()) {
            try {
                if (client && typeof client.removeChannel === "function") {
                    client.removeChannel(ch);
                } else if (typeof ch.unsubscribe === "function") {
                    ch.unsubscribe();
                }
            } catch {
                // ignore cleanup errors on unload
            }
        }
        activeChannels.clear();
        notifChannel = null;
    }

    window.addEventListener("beforeunload", () => {
        cleanup();
    });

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

    global.LavishRealtime = {
        subscribeTables,
        cleanup
    };
})(window);
