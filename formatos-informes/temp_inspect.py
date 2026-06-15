import zipfile
import pathlib
import xml.etree.ElementTree as ET
from pathlib import Path
p = Path(r'FOR_HEL_13__INFORME DE MANTENIMIENTO - VER 1_PINZAS-131386224-mariovela (2).xlsx')
ns = {'main':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(p, 'r') as z:
    ss_root = ET.fromstring(z.read('xl/sharedStrings.xml'))
    sst = []
    for si in ss_root.findall('main:si', ns):
        t = si.find('main:t', ns)
        if t is not None:
            sst.append(t.text)
        else:
            sst.append(''.join([tt.text for tt in si.findall('.//main:t', ns=ns)]))
    ws_root = ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
    rows = ws_root.findall('main:sheetData/main:row', ns)
    for row in rows[:40]:
        cells = []
        for c in row.findall('main:c', ns):
            r = c.attrib.get('r')
            v = c.find('main:v', ns)
            t = c.attrib.get('t')
            if v is not None:
                val = v.text
                if t == 's':
                    val = sst[int(val)]
            else:
                val = ''
            cells.append((r, val))
        if cells:
            print(row.attrib.get('r'), cells)
