"""all-India institutions: estimated courses and a prominence order

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-02 21:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('institutions', sa.Column('prominence', sa.Integer(), server_default='0', nullable=False))
    op.create_index(op.f('ix_institutions_prominence'), 'institutions', ['prominence'], unique=False)
    op.add_column('programs', sa.Column('estimated', sa.Boolean(), server_default='false', nullable=False))


def downgrade() -> None:
    op.drop_column('programs', 'estimated')
    op.drop_index(op.f('ix_institutions_prominence'), table_name='institutions')
    op.drop_column('institutions', 'prominence')
