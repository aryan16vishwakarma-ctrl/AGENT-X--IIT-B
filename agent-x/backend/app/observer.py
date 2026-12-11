from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import IsolationForest


class Observer:
    def __init__(self, directory):
        path = directory / "observer-v1.joblib"
        if path.exists():
            self.model = joblib.load(path)
        else:
            rng = np.random.default_rng(41)
            normal = np.column_stack(
                (
                    rng.poisson(2, 2000),
                    rng.binomial(2, 0.07, 2000),
                    rng.binomial(2, 0.16, 2000),
                )
            )
            self.model = IsolationForest(
                n_estimators=96, contamination=0.035, random_state=41
            ).fit(normal)
            joblib.dump(self.model, path)

    def assess(self, recent, resource):
        changes = sum(
            a != b
            for a, b in zip(
                [r["resource"] for r in recent],
                [r["resource"] for r in recent][1:] + [resource],
            )
        )
        features = [
            len(recent) + 1,
            sum(r["decision"] == "denied" for r in recent),
            changes,
        ]
        score = round(float(-self.model.decision_function([features])[0]) * 10000)
        # Supplement the model beyond its training range, where tree scores saturate.
        hold = score > 0 or features[0] >= 9
        return {
            "scoreBps": score,
            "category": "review" if hold else "normal",
            "requests60s": features[0],
            "recentDenials": features[1],
            "resourceChanges": changes,
            "recommendation": (
                "Review activity and consider revoking this mission"
                if hold
                else "Continue within mission scope"
            ),
        }
