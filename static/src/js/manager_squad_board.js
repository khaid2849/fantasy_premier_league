/** @odoo-module */

import { onWillStart, onWillUpdateProps, proxy, t, useProps } from "@odoo/owl";
import { deserializeDateTime } from "@web/core/l10n/dates";
import { _t } from "@web/core/l10n/translation";
import { useService } from "@web/core/utils/hooks";
import { FplPitchBase } from "./pitch_base";

/**
 * Current squad of a manager (team of the next deadline, the "Picks" tab of
 * the manager form) on a pitch: transfer summary, starting XI, bench and the
 * details of the selected player, with prices instead of points.
 *
 * Read only, all the data comes from fpl.manager.team/get_squad_pitch_data:
 * the squad itself is synced with the manager (form opening, buttons, cron).
 */
export class FplSquadBoard extends FplPitchBase {
    static template = "fantasy_premier_league.SquadBoard";
    props = useProps({
        managerId: t.or([t.number(), t.boolean()]),
        // Changes when the record is reloaded (e.g. after a sync): the squad is fetched again
        syncKey: t.string().optional(),
    });

    setup() {
        this.orm = useService("orm");
        this.action = useService("action");
        this.notification = useService("notification");

        this.state = proxy({
            data: null,
            hasToken: true,
            selectedId: false,
            loading: false,
            loaded: false,
        });
        this.loadToken = 0;

        onWillStart(() => this.loadSquad(this.props.managerId));
        onWillUpdateProps((nextProps) => {
            if (nextProps.managerId !== this.props.managerId || nextProps.syncKey !== this.props.syncKey) {
                if (nextProps.managerId !== this.props.managerId) {
                    this.state.selectedId = false;
                }
                this.loadSquad(nextProps.managerId);
            }
        });
    }

    async loadSquad(managerId) {
        if (!managerId) {
            this.state.data = null;
            this.state.loaded = true;
            return;
        }
        const token = ++this.loadToken;
        this.state.loading = true;
        try {
            const data = await this.orm.call("fpl.manager.team", "get_squad_pitch_data", [[managerId]]);
            if (token !== this.loadToken) {
                return;
            }
            this.state.data = data.found ? data : null;
            this.state.hasToken = data.found || data.has_token;
            this.keepSelection();
        } catch (error) {
            if (token === this.loadToken) {
                this.state.data = null;
                const title = _t("Could not get the squad");
                this.notification.add(error.data?.message || error.message || title, { title, type: "danger" });
            }
        } finally {
            if (token === this.loadToken) {
                this.state.loading = false;
                this.state.loaded = true;
            }
        }
    }

    openPlayer(elementId) {
        this.action.doAction({
            type: "ir.actions.act_window",
            res_model: "fpl.elements",
            res_id: elementId,
            views: [[false, "form"]],
            target: "current",
        });
    }

    // ------------------------------------------------------------------
    // Template helpers
    // ------------------------------------------------------------------

    get captain() {
        return this.players.find((p) => p.is_captain);
    }

    get viceCaptain() {
        return this.players.find((p) => p.is_vice_captain);
    }

    /** Chips played for the next deadline show in the multipliers. */
    get isTripleCaptain() {
        return this.captain?.multiplier === 3;
    }

    get isBenchBoost() {
        return Boolean(this.state.data?.bench.some((p) => p.multiplier > 0));
    }

    /** No points yet: the cards show the opponents of the gameweek. */
    hasStarted() {
        return false;
    }

    cardBottom(player) {
        return this.opponentsLabel(player);
    }

    get deadline() {
        const deadline = this.state.data?.event?.deadline_time;
        return deadline ? deserializeDateTime(deadline).toFormat("ccc d LLL · HH:mm") : "";
    }

    get syncedAgo() {
        const syncedAt = this.state.data?.synced_at;
        return syncedAt ? deserializeDateTime(syncedAt).toRelative() : "";
    }

    get summaryItems() {
        const s = this.state.data.summary;
        const profit = (s.selling_value || 0) - (s.purchase_value || 0);
        const unlimited = s.transfers_status === "unlimited";
        const hits = unlimited ? 0 : Math.max((s.transfers_made || 0) - (s.transfers_limit || 0), 0);
        let transfersNote = unlimited ? _t("Unlimited") : _t("%s free", s.transfers_limit || 0);
        if (hits && s.transfers_cost) {
            transfersNote = _t("-%s pts", hits * s.transfers_cost);
        }
        return [
            { label: _t("Bank"), value: this.formatMoney(s.bank) },
            { label: _t("Squad value"), value: this.formatMoney(s.value) },
            {
                label: _t("Selling value"),
                value: this.formatMoney(s.selling_value),
                note: profit ? `${profit > 0 ? "+" : "-"}${this.formatMoney(Math.abs(profit))}` : "",
                noteClass: profit > 0 ? "text-success" : profit < 0 ? "text-danger" : "",
            },
            {
                label: _t("Transfers made"),
                value: s.transfers_made || 0,
                note: transfersNote,
                noteClass: hits ? "text-danger" : "",
            },
        ];
    }

    get emptyMessage() {
        if (!this.props.managerId) {
            return _t("Save the manager team to see its squad.");
        }
        if (!this.state.hasToken) {
            return _t("The squad is private: connect the FPL token of this manager ('Update FPL Token'), then sync.");
        }
        return _t("No squad yet: sync the manager data.");
    }

    priceChange(player) {
        const change = player.cost_change_event;
        return change ? `${change > 0 ? "▲" : "▼"} ${this.formatMoney(Math.abs(change))}` : "";
    }

    playerFigures(player) {
        return [
            { label: _t("Form"), value: player.form },
            { label: _t("Expected pts"), value: player.ep_next },
            { label: _t("Season pts"), value: player.total_points },
            { label: _t("Selected by"), value: `${player.selected_by_percent}%` },
        ];
    }
}
