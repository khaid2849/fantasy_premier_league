/** @odoo-module */

import { Component } from "@odoo/owl";
import { deserializeDateTime } from "@web/core/l10n/dates";
import { _t } from "@web/core/l10n/translation";

const { DateTime } = luxon;

/**
 * Presentation helpers shared by the pitch views (gameweek picks board and
 * current squad board): player cards, captaincy and availability badges,
 * fixtures.
 *
 * Subclasses keep the loaded data in ``state.data`` (``rows``: starting XI by
 * line, ``bench``), the selected player in ``state.selectedId``, and define
 * the ``isTripleCaptain`` and ``isBenchBoost`` getters.
 */
export class FplPitchBase extends Component {
    // ------------------------------------------------------------------
    // Selection
    // ------------------------------------------------------------------

    get players() {
        const data = this.state.data;
        return data ? [...data.rows.flat(), ...data.bench] : [];
    }

    get selectedPlayer() {
        return this.players.find((p) => p.id === this.state.selectedId) || null;
    }

    selectPlayer(playerId) {
        this.state.selectedId = playerId;
    }

    /** Keep the selected player when he is still in the squad, else select the captain. */
    keepSelection() {
        const players = this.players;
        if (!players.some((p) => p.id === this.state.selectedId)) {
            const captain = players.find((p) => p.is_captain) || players[0];
            this.state.selectedId = captain ? captain.id : false;
        }
    }

    get isTripleCaptain() {
        return false;
    }

    get isBenchBoost() {
        return false;
    }

    // ------------------------------------------------------------------
    // Formatting
    // ------------------------------------------------------------------

    formatRank(rank) {
        return rank ? rank.toLocaleString() : "–";
    }

    formatMoney(value) {
        return `£${(value || 0).toFixed(1)}m`;
    }

    // ------------------------------------------------------------------
    // Player card
    // ------------------------------------------------------------------

    /** C / TC / V badge of a player, "" for the others. */
    roleBadge(player) {
        if (player.is_captain) {
            return this.isTripleCaptain ? "TC" : "C";
        }
        return player.is_vice_captain ? "V" : "";
    }

    roleLabel(player) {
        return { TC: _t("Triple captain"), C: _t("Captain"), V: _t("Vice-captain") }[this.roleBadge(player)] || "";
    }

    autoSubTitle(player) {
        return player.auto_sub === "in"
            ? _t("Automatic substitution: came in from the bench")
            : _t("Automatic substitution: did not play, replaced from the bench");
    }

    cardAriaLabel(player) {
        const parts = [
            player.name,
            player.team_name,
            this.hasStarted(player) ? _t("%s points", player.points) : this.cardBottom(player),
        ];
        const role = this.roleLabel(player);
        if (role) {
            parts.push(role);
        }
        if (player.status !== "a") {
            parts.push(this.statusHeadline(player));
        }
        return parts.join(", ");
    }

    isLive(player) {
        return player.fixtures.some((f) => f.live);
    }

    hasStarted(player) {
        return player.fixtures.some((f) => f.started);
    }

    /** Opponent(s) of the player in the gameweek, "–" on a blank gameweek. */
    opponentsLabel(player) {
        if (!player.fixtures.length) {
            return "–";
        }
        return player.fixtures.map((f) => `${f.opponent} (${f.is_home ? "H" : "A"})`).join(", ");
    }

    /** Points once a fixture of the player has kicked off, else his opponent(s). */
    cardBottom(player) {
        return this.hasStarted(player) ? String(player.points) : this.opponentsLabel(player);
    }

    isBenchCounted(player) {
        return player.bench_order === 0 || this.isBenchBoost;
    }

    benchLabel(player) {
        return player.position === "GKP" ? "GKP" : `${player.bench_order - 1}. ${player.position}`;
    }

    // ------------------------------------------------------------------
    // Availability
    // ------------------------------------------------------------------

    /**
     * Availability flag of a player, null when available.
     *
     * @returns {{ cls: string, icon: string, title: string } | null}
     */
    statusFlag(player) {
        const status = player.status;
        if (!status || status === "a") {
            return null;
        }
        let cls = "o_fpl_status_out";
        let icon = "!";
        if (status === "d") {
            const chance = player.chance ?? 50;
            cls = chance >= 75 ? "o_fpl_status_75" : chance >= 50 ? "o_fpl_status_50" : "o_fpl_status_25";
        } else if (status === "i") {
            cls = "o_fpl_status_injured";
            icon = "+";
        } else if (status === "s") {
            cls = "o_fpl_status_suspended";
            icon = "";
        }
        return { cls, icon, title: this.statusText(player) };
    }

    /** "Injured", "Doubtful · 75% chance of playing", ... */
    statusHeadline(player) {
        if (player.status === "d" && player.chance !== null) {
            return _t("%(status)s · %(chance)s% chance of playing", {
                status: player.status_label,
                chance: player.chance,
            });
        }
        return player.status_label;
    }

    statusText(player) {
        const headline = this.statusHeadline(player);
        return player.news ? `${headline} – ${player.news}` : headline;
    }

    newsDate(player) {
        if (!player.news_added) {
            return "";
        }
        const date = DateTime.fromISO(player.news_added);
        return date.isValid ? date.toLocaleString(DateTime.DATE_MED) : "";
    }

    // ------------------------------------------------------------------
    // Fixtures
    // ------------------------------------------------------------------

    fixtureCenter(fixture) {
        return fixture.started ? `${fixture.home_score ?? 0} – ${fixture.away_score ?? 0}` : _t("vs");
    }

    fixtureStatus(fixture) {
        if (fixture.live) {
            return _t("Live · %s'", fixture.minutes || 0);
        }
        if (fixture.finished) {
            return _t("Full time");
        }
        if (fixture.started) {
            return _t("In progress");
        }
        return fixture.kickoff_time
            ? deserializeDateTime(fixture.kickoff_time).toFormat("ccc d LLL · HH:mm")
            : _t("Kick-off to be confirmed");
    }
}
