import copy,json,unittest
from pathlib import Path
from check_certificate import verify,canonical,sha,ROOT
REPORT=json.loads((ROOT/'proof/audit-report.json').read_text())
class CertificateTests(unittest.TestCase):
    def altered(self,index,mutate):
        r=copy.deepcopy(REPORT)
        mutate(r['results'][index]['result'])
        r['results'][index]['resultSha256']=sha(canonical(r['results'][index]['result']))
        return r
    def test_retained(self):
        self.assertEqual(verify(REPORT),{'feasible-witness-confirmed':6,'hold-confirmed':22,'infeasible-cut-confirmed':3,'meter-conflict-confirmed':1})
    def test_forged_witness_rehash_still_fails(self):
        r=self.altered(0,lambda x:x['proof']['values'][2].update(kg='101'))
        with self.assertRaises(ValueError):verify(r)
    def test_forged_cut_rehash_still_fails(self):
        r=self.altered(2,lambda x:x['proof'].update(reachableVertices=[]))
        with self.assertRaises(ValueError):verify(r)
    def test_false_local_result_rehash_still_fails(self):
        r=self.altered(2,lambda x:x['isolated'][0].update(locallyConsistent=False))
        with self.assertRaises(ValueError):verify(r)
    def test_hold_cannot_contain_proof(self):
        i=next(i for i,x in enumerate(REPORT['results']) if x['decision']=='HOLD')
        r=self.altered(i,lambda x:x.update(proof={'kind':'feasible-assignment'}))
        with self.assertRaises(ValueError):verify(r)
    def test_unmatched_receipt_hash(self):
        r=copy.deepcopy(REPORT);r['receipts'][0]['sha256']='0'*64
        with self.assertRaises(ValueError):verify(r)
    def test_wrong_input_digest(self):
        r=copy.deepcopy(REPORT);r['results'][0]['inputSha256']='0'*64
        with self.assertRaises(ValueError):verify(r)
    def test_meter_conflict_forged(self):
        i=next(i for i,x in enumerate(REPORT['results']) if x['decision']=='TRANSFER_MEASUREMENTS_CONFLICT')
        r=self.altered(i,lambda x:x['conflicts'][0].update(sendingKg=['0','0']))
        with self.assertRaises(ValueError):verify(r)
if __name__=='__main__':unittest.main()
