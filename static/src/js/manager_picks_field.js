/** @odoo-module */

import { proxy, t, useProps } from "@odoo/owl";
import { browser } from "@web/core/browser/browser";
import { registry } from "@web/core/registry";
import { X2ManyField, x2ManyField, x2ManyFieldProps } from "@web/views/fields/x2many/x2many_field";
import { FplSquadBoard } from "./manager_squad_board";

const VIEW_MODE_KEY = "fantasy_premier_league.manager_picks_view_mode";
const VIEW_MODES = ["pitch", "list"];

/**
 * "Picks" tab of the manager form: the squad either as the usual list (the
 * inline list of the field) or on a pitch, as the user chooses. The choice
 * is remembered in the browser.
 *
 * Usage: <field name="pick_ids" widget="fpl_manager_picks" options="{'default_mode': 'pitch'}"/>
 */
export class FplManagerPicksField extends X2ManyField {
    static template = "fantasy_premier_league.ManagerPicksField";
    static components = { ...X2ManyField.components, FplSquadBoard };
    props = useProps({
        ...x2ManyFieldProps,
        defaultMode: t.string().optional(),
    });

    setup() {
        super.setup();
        const stored = browser.localStorage.getItem(VIEW_MODE_KEY);
        this.display = proxy({
            mode: VIEW_MODES.includes(stored) ? stored : this.props.defaultMode || "pitch",
        });
    }

    setDisplayMode(mode) {
        this.display.mode = mode;
        browser.localStorage.setItem(VIEW_MODE_KEY, mode);
    }

    /** Changes when the record is reloaded with another squad or after a sync. */
    get squadSyncKey() {
        const record = this.props.record;
        const picks = record.data[this.props.name].records.map((pick) => pick.resId).join(",");
        const lastSync = record.data.last_sync_date;
        return `${lastSync ? lastSync.toISO() : ""}|${picks}`;
    }
}

registry.category("fields").add("fpl_manager_picks", {
    ...x2ManyField,
    component: FplManagerPicksField,
    extractProps(fieldInfo, dynamicInfo) {
        return {
            ...x2ManyField.extractProps(fieldInfo, dynamicInfo),
            defaultMode: VIEW_MODES.includes(fieldInfo.options.default_mode) ? fieldInfo.options.default_mode : "pitch",
        };
    },
});
