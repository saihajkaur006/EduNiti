"""colleges: who can enrol (all, women or men)

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-02 16:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('institutions', sa.Column('admits', sa.String(length=10), server_default='all', nullable=False))


def downgrade() -> None:
    op.drop_column('institutions', 'admits')
