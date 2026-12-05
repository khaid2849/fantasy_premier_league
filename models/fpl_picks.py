from markupsafe import Markup

from odoo import api, fields, models


class FPLPicks(models.Model):
    _name = 'fpl.picks'
    _description = 'FPL Picks'
    _order = 'position, id'

    element_id = fields.Many2one('fpl.elements', string='Player', index=True)
    position = fields.Integer(string='Position')
    multiplier = fields.Integer(string='Multiplier')
    team_id = fields.Many2one('fpl.teams', string='Team', related='element_id.fpl_team_id')
    is_captain = fields.Boolean(string='Is Captain')
    is_vice_captain = fields.Boolean(string='Is Vice Captain')
    element_type_id = fields.Many2one('fpl.element.types', string='Element Type')
    selling_price = fields.Float(string='Selling Price')
    purchase_price = fields.Float(string='Purchase Price')
    currency_id = fields.Many2one('res.currency', string='Currency')
    manager_id = fields.Many2one('fpl.manager.team', string='Manager', required=True, index=True,
                                 ondelete='cascade')
    web_name = fields.Char(string='Web Name', related='element_id.web_name')
    team_display = fields.Html(compute='_compute_team_display', sanitize=False)

    @api.depends('team_id.photo_checksum', 'team_id.short_name')
    def _compute_team_display(self):
        for rec in self:
            rec.team_display = Markup(
                '<img src="%s" style="width: 20px; height: 20px; border-radius: 10px;"/> '
                '<span style="font-size: 12px;">%s</span>'
            ) % (rec.team_id._logo_url(), rec.team_id.short_name or '') if rec.team_id else False

    # ------------------------------------------------------------------
    # Pitch view
    # ------------------------------------------------------------------

    def _get_pitch_player(self, team_fixtures, statuses):
        """One player of the squad pitch view (same keys as the gameweek
        picks pitch view, with prices instead of points).

        :param list team_fixtures: fixtures of the player's team in the
            gameweek of the squad (none on a blank gameweek, two on a double one)
        :param dict statuses: labels of the ``fpl.elements`` statuses
        """
        self.ensure_one()
        element = self.element_id
        team = element.fpl_team_id
        element_type = self.element_type_id or element.element_type_id
        position = element_type.plural_name_short or ''
        # The squad is the team of the next deadline: next round availability.
        # Char field, False when FPL gives no estimate (int(False) would be 0)
        chance = element.chance_of_playing_next_round
        chance = int(chance) if chance and str(chance).isdigit() else None
        status = element.status or 'a'
        PickLines = self.env['fpl.gameweek.pick.lines']
        return {
            'id': self.id,
            'element_id': element.id,
            'name': element.web_name or '',
            'full_name': element.display_name or '',
            'team_id': team.id,
            'team_name': team.name or '',
            'position': position,
            'position_name': element_type.singular_name or position,
            'shirt_url': f"/web/image/fpl.teams/{team.id}/{'shirt_gkp_image' if position == 'GKP' else 'shirt_image'}",
            'multiplier': self.multiplier,
            'is_captain': self.is_captain,
            'is_vice_captain': self.is_vice_captain,
            'bench_order': max(self.position - 11, 0),
            'auto_sub': False,
            'status': status,
            'status_label': statuses.get(status, ''),
            'chance': chance,
            'news': element.news or '',
            'news_added': element.news_added or False,
            'selling_price': self.selling_price,
            'purchase_price': self.purchase_price,
            'now_cost': element.now_cost,
            # Tenths of million in the API
            'cost_change_event': (element.cost_change_event or 0) / 10,
            'form': element.form or '0.0',
            'ep_next': element.ep_next or '0.0',
            'total_points': int(element.total_points or 0),
            'selected_by_percent': element.selected_by_percent or '0.0',
            'fixtures': [PickLines._get_pitch_fixture(fixture, team, []) for fixture in team_fixtures],
        }
