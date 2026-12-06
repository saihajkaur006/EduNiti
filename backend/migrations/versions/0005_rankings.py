"""rankings: NIRF ranks linked to institutions

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-02 22:00:00
"""
from alembic import op
import sqlalchemy as sa


revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('rankings',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('institution_id', sa.String(length=64), nullable=False),
    sa.Column('source', sa.String(length=20), nullable=False),
    sa.Column('year', sa.Integer(), nullable=False),
    sa.Column('category', sa.String(length=30), nullable=False),
    sa.Column('rank', sa.Integer(), nullable=False),
    sa.Column('label', sa.String(length=20), nullable=False),
    sa.Column('score', sa.Float(), nullable=True),
    sa.ForeignKeyConstraint(['institution_id'], ['institutions.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_rankings_institution_id'), 'rankings', ['institution_id'], unique=False)
    op.create_index(op.f('ix_rankings_rank'), 'rankings', ['rank'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_rankings_rank'), table_name='rankings')
    op.drop_index(op.f('ix_rankings_institution_id'), table_name='rankings')
    op.drop_table('rankings')
