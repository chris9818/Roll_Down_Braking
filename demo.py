from physics import run, Calibration, ROADS
for road in ROADS:
    for enabled in (True,False):
        r=run(road,Calibration(enabled=enabled))
        print(f'{road:5} ABS {enabled!s:5} {r["distance"]:7.2f} m {r["time"]:6.2f} s stopped={r["stopped"]}')
