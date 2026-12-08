"""Fictional 2-axle longitudinal braking game model with weight transfer and hydraulic lag.

Not validated for real vehicles. Uses SI units internally and 2nd-order midpoint (RK2) integration.
"""
from dataclasses import dataclass
import math

ROADS = {'dry': (1.0, .16, .72), 'wet': (.65, .12, .64), 'snow': (.28, .10, .79), 'ice': (.12, .07, .65)}


@dataclass(frozen=True)
class Calibration:
    target: float = .15
    gain: float = 6.
    release: float = 5.
    enabled: bool = True
    bias: float = .62


def run(road='wet', cal=Calibration(), dt=.002):
    if not math.isfinite(dt) or dt <= 0:
        raise ValueError('dt must be finite and positive')
    if not (0. < cal.bias < 1.):
        raise ValueError('bias must be between 0 and 1')
    mu, peak, locked = ROADS[road]
    # Half-car longitudinal plant (1 front wheel + 1 rear wheel, 375 kg static load per axle).
    m_total, wheelbase, cg_height = 750., 2.60, .55
    tau_load, tau_hyd, abs_min_speed = .025, .005, .8
    r, inertia, base_torque = .31, 1.2, 1600.
    t_front_max = 2. * cal.bias * base_torque
    t_rear_max = 2. * (1. - cal.bias) * base_torque
    stop_speed, timeout, sample_interval = .05, 90., .05

    v = 80 / 3.6
    wf = wr = v / r
    uf = ur = pf = pr = a_filt = x = t = 0.
    samples = []
    axle_samples = []
    next_sample = 0
    peak_front_load_ratio = .5

    def grip_mu(s):
        return mu * (s / peak if s <= peak else 1. - (1. - locked) * (s - peak) / (1. - peak))

    def axle_normal_loads(af):
        delta_n = (m_total * af * cg_height) / wheelbase
        nf = max(.15 * m_total * 9.81, min(.85 * m_total * 9.81, .5 * m_total * 9.81 + delta_n))
        return nf, m_total * 9.81 - nf

    def eval_derivs(v_, wf_, wr_, uf_, ur_, pf_, pr_, af_):
        sf = max(0., min(1., (v_ - r * wf_) / max(v_, .1)))
        sr = max(0., min(1., (v_ - r * wr_) / max(v_, .1)))
        nf, nr = axle_normal_loads(af_)
        ff = nf * grip_mu(sf)
        fr = nr * grip_mu(sr)
        decel = (ff + fr) / m_total
        abs_on = cal.enabled and v_ > abs_min_speed
        if abs_on:
            duf = (cal.gain if sf <= cal.target else cal.release) * (cal.target - sf)
            dur = (cal.gain if sr <= cal.target else cal.release) * (cal.target - sr)
        else:
            duf = dur = 10. if (not cal.enabled or cal.gain > 0) else 0.
        dpf = (uf_ - pf_) / tau_hyd
        dpr = (ur_ - pr_) / tau_hyd
        dwf = (ff * r - pf_ * t_front_max) / inertia
        dwr = (fr * r - pr_ * t_rear_max) / inertia
        daf = (decel - af_) / tau_load
        return decel, duf, dur, dpf, dpr, dwf, dwr, daf

    while True:
        sf = max(0., min(1., (v - r * wf) / max(v, .1)))
        sr = max(0., min(1., (v - r * wr) / max(v, .1)))
        nf, nr = axle_normal_loads(a_filt)
        front_ratio = nf / (m_total * 9.81)
        if front_ratio > peak_front_load_ratio:
            peak_front_load_ratio = front_ratio
        stopped = v <= stop_speed
        if stopped or t >= timeout or t + 1e-9 >= next_sample * sample_interval:
            w_eff = front_ratio * wf + (1. - front_ratio) * wr
            s_eff = front_ratio * sf + (1. - front_ratio) * sr
            p_eff = .5 * (pf + pr)
            samples.append((t, v * 3.6, w_eff * r * 3.6, s_eff, p_eff))
            axle_samples.append((t, sf, sr, front_ratio, pf, pr, wf * r * 3.6, wr * r * 3.6))
            next_sample = math.floor((t + 1e-9) / sample_interval) + 1
        if stopped or t >= timeout:
            break

        k1 = eval_derivs(v, wf, wr, uf, ur, pf, pr, a_filt)
        remaining = timeout - t
        step = min(dt, remaining)
        hs = .5 * step
        k2 = eval_derivs(
            max(stop_speed, v - k1[0] * hs),
            max(0., wf + k1[5] * hs),
            max(0., wr + k1[6] * hs),
            max(0., min(1., uf + k1[1] * hs)),
            max(0., min(1., ur + k1[2] * hs)),
            max(0., min(1., pf + k1[3] * hs)),
            max(0., min(1., pr + k1[4] * hs)),
            max(0., a_filt + k1[7] * hs),
        )
        decel = k2[0]
        if decel > 0 and v - decel * step <= stop_speed:
            step = (v - stop_speed) / decel
            new_speed = stop_speed
        else:
            new_speed = v - decel * step

        uf = max(0., min(1., uf + k2[1] * step))
        ur = max(0., min(1., ur + k2[2] * step))
        pf = max(0., min(1., pf + k2[3] * step))
        pr = max(0., min(1., pr + k2[4] * step))
        wf = max(0., wf + k2[5] * step)
        wr = max(0., wr + k2[6] * step)
        a_filt = max(0., a_filt + k2[7] * step)
        x += (v + new_speed) * .5 * step
        v = new_speed
        t = timeout if step == remaining else t + step

    return {
        'distance': x,
        'time': t,
        'stopped': stopped,
        'samples': samples,
        'axle_samples': axle_samples,
        'peak_front_load_ratio': peak_front_load_ratio,
    }
