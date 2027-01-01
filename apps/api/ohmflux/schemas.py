from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class AnalysisSpecIn(BaseModel):
    type: Literal["dc_op", "ac_sweep", "tran_be"] = "dc_op"
    relative_tolerance: float = Field(default=1e-8, gt=0, le=1e-2)
    absolute_tolerance: float = Field(default=1e-10, gt=0, le=1e-2)
    backward_error_limit: float = Field(default=1e-8, gt=0, le=1e-2)
    f_start_hz: float = Field(default=10.0, gt=0)
    f_stop_hz: float = Field(default=100_000.0, gt=0)
    points_per_decade: int = Field(default=12, ge=1, le=200)
    t_stop_s: float = Field(default=0.006, gt=0)
    t_step_s: float = Field(default=0.0001, gt=0)


class ValidateCircuitIn(BaseModel):
    netlist: str = Field(..., max_length=262_144)
    title: str = Field(default="Untitled circuit", max_length=120)


class CreateProjectIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=600)
    preset_id: str | None = None
    netlist: str | None = Field(default=None, max_length=262_144)


class CreateRevisionIn(BaseModel):
    netlist: str = Field(..., max_length=262_144)
    title: str | None = Field(default=None, max_length=120)
    source_kind: Literal["netlist", "form", "preset"] = "netlist"


class CreateRunIn(BaseModel):
    revision_id: str
    analysis: AnalysisSpecIn = Field(default_factory=AnalysisSpecIn)
    mode: Literal["baseline", "adaptive", "manual"] = "adaptive"
    requested_method: str | None = None
    reference_compare: bool = False
    idempotency_key: str | None = Field(default=None, max_length=128)


class CreateReportIn(BaseModel):
    run_id: str | None = None
    suite_id: str | None = None


class UpdateSettingsIn(BaseModel):
    blas_threads: int | None = Field(default=None, ge=1, le=4)
    wall_timeout_s: float | None = Field(default=None, ge=5.0, le=90.0)
    queue_max_pending: int | None = Field(default=None, ge=1, le=16)
    reduced_motion: bool | None = None
    default_rtol: float | None = Field(default=None, gt=0, le=1e-2)
    default_atol: float | None = Field(default=None, gt=0, le=1e-2)
