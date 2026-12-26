import copy,json,unittest
from check_sensitivity import check,ROOT
report=json.loads((ROOT/'proof'/'sensitivity-report.json').read_text())
class SensitivityTests(unittest.TestCase):
    def test_retained(self):self.assertEqual(check(report),{'MINIMUM_HYPOTHETICAL_WIDENING':1,'NO_FEASIBLE_WIDENING_WITHIN_LIMIT':2,'ALREADY_CONSISTENT':1})
    def test_missing_diagnostic_rejected(self):
        r=copy.deepcopy(report);r['results'].pop()
        with self.assertRaises(ValueError):check(r)
    def test_false_minimum_rejected(self):
        r=copy.deepcopy(report);r['results'][0]['result']['minimumExtraKg']='13'
        with self.assertRaises(ValueError):check(r)
    def test_false_minimality_cut_rejected(self):
        r=copy.deepcopy(report);r['results'][0]['result']['infeasibleImmediatelyBelow']['reachableVertices']=[]
        with self.assertRaises(ValueError):check(r)
    def test_forged_witness_rejected(self):
        r=copy.deepcopy(report);r['results'][0]['result']['feasibleAtMinimum']['values'][-1]['kg']='19'
        with self.assertRaises(ValueError):check(r)
if __name__=='__main__':unittest.main()
