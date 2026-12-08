import unittest, math
from physics import run, Calibration, ROADS
class PhysicsTests(unittest.TestCase):
    def test_repeatable(self): self.assertEqual(run(),run())
    def test_bounds(self):
        for road in ROADS:
            for enabled in (True,False):
                r=run(road,Calibration(enabled=enabled)); self.assertTrue(r['stopped']); self.assertGreater(r['distance'],0)
                for t,v,w,s,p in r['samples']:
                    self.assertTrue(all(math.isfinite(a) for a in (t,v,w,s,p))); self.assertGreaterEqual(v,0); self.assertGreaterEqual(w,0); self.assertTrue(0<=s<=1 and 0<=p<=1)
    def test_surface(self): self.assertLess(run('dry')['distance'],run('ice')['distance'])
    def test_calibration(self): self.assertNotAlmostEqual(run(cal=Calibration(target=.05))['distance'],run(cal=Calibration(target=.25))['distance'])

    def test_step_size_convergence(self):
        for road in ROADS:
            with self.subTest(road=road):
                reference = run(road, dt=.00025)
                coarse = run(road, dt=.004)
                default = run(road)
                self.assertAlmostEqual(default['distance'], reference['distance'], delta=.05)
                self.assertAlmostEqual(default['time'], reference['time'], delta=.03)
                self.assertLess(abs(default['time'] - reference['time']),
                                abs(coarse['time'] - reference['time']))

    def test_terminal_sample(self):
        result = run()
        self.assertEqual(result['samples'][0], (0., 80., 80., 0., 0.))
        self.assertEqual(result['samples'][-1][0], result['time'])
        self.assertAlmostEqual(result['samples'][-1][1], .18)
        self.assertTrue(all(left[0] < right[0] for left, right in
                            zip(result['samples'], result['samples'][1:])))

    def test_no_brake_reaches_exact_timeout(self):
        result = run(cal=Calibration(gain=0), dt=.007)
        self.assertFalse(result['stopped'])
        self.assertEqual(result['time'], 90.)
        self.assertAlmostEqual(result['distance'], 2000.)
        self.assertEqual(result['samples'][-1], (90., 80., 80., 0., 0.))

    def test_invalid_step_sizes(self):
        for step in (0, -1, math.inf, math.nan):
            with self.subTest(step=step), self.assertRaises(ValueError):
                run(dt=step)

    def test_wet_mission(self):
        self.assertGreater(run()['distance'], 45.)
        result = run(cal=Calibration(target=.12, gain=30))
        self.assertTrue(result['stopped'])
        self.assertLessEqual(result['distance'], 45.)

    def test_weight_transfer_and_bias(self):
        dry = run('dry')
        ice = run('ice')
        self.assertGreater(dry['peak_front_load_ratio'], .65)
        self.assertGreater(dry['peak_front_load_ratio'], ice['peak_front_load_ratio'])
        balanced = run('wet', Calibration(enabled=False, bias=.62))
        rear_heavy = run('wet', Calibration(enabled=False, bias=.45))
        self.assertNotAlmostEqual(balanced['distance'], rear_heavy['distance'])
if __name__=='__main__': unittest.main()
