/** @odoo-module **/

import { useState } from "@odoo/owl";
import { ListController } from "@web/views/list/list_controller";
import { registry } from "@web/core/registry";
import { listView } from "@web/views/list/list_view";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";

// Placeholder rows of the loading table (the Premier League has 20 clubs)
const LOADER_ROWS = Array.from({ length: 20 }, (_, index) => index + 1);

/**
 * "League Standings" menu: the table is refreshed from the live Premier
 * League API every time the menu is opened.
 *
 * The table is only shown once that refresh is done, a loading animation
 * stands in meanwhile: the user never sees the stale table, then the new one.
 */
class FplTableStandingsListController extends ListController {
    static template = "fantasy_premier_league.TableStandingsListView";

    setup() {
        super.setup();
        this.searchBarToggler.state.showSearchBar = false;
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.standings = useState({ syncing: true });
        this.loaderRows = LOADER_ROWS;

        // Started right away: runs alongside the initial load of the list
        this.syncStandings();
    }

    async syncStandings() {
        try {
            // Silent: our own animation replaces the loading indicator of the web client
            const synced = await this.orm.silent.call("fpl.table.standings", "action_sync_standings", []);
            // False: refreshed less than a minute ago, the stored table is current
            if (synced) {
                await this.model.load();
            }
        } catch (error) {
            console.error("Error syncing table standings:", error);
            this.notification.add(
                _t("Failed to refresh live standings - showing the last known data."),
                { type: "warning" }
            );
        } finally {
            this.standings.syncing = false;
        }
    }
}

const FplTableStandingsListView = {
    ...listView,
    Controller: FplTableStandingsListController,
};

registry.category("views").add("fpl_table_standings_list_view", FplTableStandingsListView);
