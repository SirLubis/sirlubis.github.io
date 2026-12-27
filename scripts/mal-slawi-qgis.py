"""Membuat peta asal pengunjung tiga mal di Slawi langsung di QGIS, dari data RBI 1:25.000.

Dijalankan oleh scripts/mal-slawi.mjs, dengan daftar kunjungannya di kunjungan.json. Jaraknya ditulis ke jarak.json.
"""
import json
import os
import traceback

from qgis.core import *
from qgis.PyQt.QtGui import QColor, QFont

application = QgsApplication([], False)
application.initQgis()
WORK = os.environ['MALSLAWI']
RBI = WORK + '/tegal.gdb'
UTM = QgsCoordinateReferenceSystem('EPSG:32749')
WGS = QgsCoordinateReferenceSystem('EPSG:4326')
log = open(WORK + '/qgis.log', 'w', encoding='utf8')
data = json.load(open(WORK + '/kunjungan.json', encoding='utf8'))
to_utm = QgsCoordinateTransform(WGS, UTM, QgsProject.instance())


def note(*words):
    print(*words, file=log, flush=True)


def add(layer):
    QgsProject.instance().addMapLayer(layer, False)
    return layer


def fill(color, line='', width='0.2'):
    return QgsFillSymbol.createSimple({'color': color, 'outline_color': line or color, 'outline_width': width if line else '0.05'})


def rbi(name, symbol, only=''):
    layer = QgsVectorLayer(f'{RBI}|layername={name}' + (f'|subset={only}' if only else ''), name)
    layer.setRenderer(QgsSingleSymbolRenderer(symbol))
    note(name, layer.isValid(), layer.featureCount())
    return add(layer)


def stroke(color, width, style='solid'):
    return QgsLineSymbol.createSimple({'color': color, 'width': str(width), 'capstyle': 'round', 'joinstyle': 'round', 'line_style': style})


def text(size, bold=False, color='#222222', halo=0, italic=False):
    font = QFont('Arial')
    font.setPointSizeF(size)
    font.setBold(bold)
    font.setItalic(italic)
    out = QgsTextFormat()
    out.setFont(font)
    out.setSize(size)
    out.setColor(QColor(color))
    if halo:
        buffer = QgsTextBufferSettings()
        buffer.setEnabled(True)
        buffer.setSize(halo)
        buffer.setColor(QColor('#ffffff'))
        out.setBuffer(buffer)
    return out


def put(layout, item, x, y, w, h):
    layout.addLayoutItem(item)
    item.attemptMove(QgsLayoutPoint(x, y, QgsUnitTypes.LayoutMillimeters))
    item.attemptResize(QgsLayoutSize(w, h, QgsUnitTypes.LayoutMillimeters))
    return item


def words(layout, value, x, y, w, h, size, bold=False, color='#222222'):
    item = QgsLayoutItemLabel(layout)
    item.setText(value)
    item.setTextFormat(text(size, bold, color))
    return put(layout, item, x, y, w, h)


def shape(layout, kind, symbol, x, y, w, h):
    item = QgsLayoutItemShape(layout)
    item.setShapeType(kind)
    item.setSymbol(symbol)
    return put(layout, item, x, y, w, h)


def picture(layout, layers, x, y, w, h, middle, scale):
    item = QgsLayoutItemMap(layout)
    put(layout, item, x, y, w, h)
    item.setCrs(UTM)
    item.setLayers(layers)
    item.setKeepLayerSet(True)
    half = (w * scale / 2000, h * scale / 2000)
    item.zoomToExtent(QgsRectangle(middle.x() - half[0], middle.y() - half[1], middle.x() + half[0], middle.y() + half[1]))
    item.setFrameEnabled(True)
    item.setFrameStrokeWidth(QgsLayoutMeasurement(0.3))
    item.setBackgroundColor(QColor('#d3e6f2'))
    return item


def ruler(layout, map_item, x, y, step, size):
    item = QgsLayoutItemScaleBar(layout)
    item.setStyle('Single Box')
    item.setLinkedMap(map_item)
    item.setUnits(QgsUnitTypes.DistanceKilometers)
    item.setUnitLabel('km')
    item.setNumberOfSegments(2)
    item.setNumberOfSegmentsLeft(0)
    item.setUnitsPerSegment(step)
    item.setHeight(2)
    item.setTextFormat(text(size))
    put(layout, item, x, y, 60, 14)
    item.update()


def labels(layer, expression, form, priority=5, distance=0, where=''):
    out = QgsPalLayerSettings()
    out.fieldName = expression
    out.isExpression = True
    out.setFormat(form)
    out.priority = priority
    if distance:
        out.placement = QgsPalLayerSettings.OrderedPositionsAroundPoint
        out.dist = distance
    layer.setLabeling(QgsVectorLayerSimpleLabeling(out))
    layer.setLabelsEnabled(True)


def centers():
    """Titik tengah tiap kelurahan atau kecamatan asal, dan titik tengah Kota Tegal."""
    towns = QgsVectorLayer(f'{RBI}|layername=ADMINISTRASI_AR_KECAMATAN', 'kecamatan')
    villages = QgsVectorLayer(f'{RBI}|layername=ADMINISTRASI_AR_DESAKEL', 'kelurahan')
    turn = QgsCoordinateTransform(towns.crs(), UTM, QgsProject.instance())

    def center(layer, rule):
        shapes = [QgsGeometry(item.geometry()) for item in layer.getFeatures(QgsFeatureRequest().setFilterExpression(rule))]
        if not shapes:
            raise ValueError('tidak ada wilayah untuk ' + rule)
        whole = QgsGeometry.unaryUnion(shapes)
        whole.transform(turn)
        return whole.centroid().asPoint()

    out = {}
    for visit in data['visits']:
        town, village = visit['town'], visit.get('village')
        key = f'{town}/{village}' if village else town
        if key in out:
            continue
        if village:
            out[key] = center(villages, f"\"WADMKC\"='{town}' AND \"NAMOBJ\"='{village}'")
        elif town == 'Kota Tegal':
            out[key] = center(towns, "\"WADMKK\"='Kota Tegal'")
        else:
            out[key] = center(towns, f"\"WADMKC\"='{town}'")
    return out


def borders():
    """Batas antarkecamatan saja, tanpa tepi lembar peta dan garis pantainya."""
    towns = QgsVectorLayer(f'{RBI}|layername=ADMINISTRASI_AR_KECAMATAN', 'kecamatan')
    shapes = [QgsGeometry(item.geometry()) for item in towns.getFeatures()]
    rim = QgsGeometry.unaryUnion(shapes).convertToType(QgsWkbTypes.LineGeometry, True).buffer(0.0002, 4)
    layer = QgsVectorLayer('MultiLineString?crs=' + towns.crs().authid(), 'batas', 'memory')
    for shape in shapes:
        item = QgsFeature()
        item.setGeometry(shape.convertToType(QgsWkbTypes.LineGeometry, True).difference(rim))
        layer.dataProvider().addFeature(item)
    layer.setRenderer(QgsSingleSymbolRenderer(stroke('#b5ae9f', 0.2)))
    return add(layer)


def main():
    project = QgsProject.instance()
    project.setCrs(UTM)
    origins = centers()
    malls = {name: to_utm.transform(QgsPointXY(mall['lon'], mall['lat'])) for name, mall in data['malls'].items()}

    lines = QgsVectorLayer('LineString?crs=EPSG:32749&field=mall:string&field=people:int&field=km:double', 'garis', 'memory')
    dots = QgsVectorLayer('Point?crs=EPSG:32749&field=name:string&field=people:int&field=slawi:int', 'asal', 'memory')
    places = QgsVectorLayer('Point?crs=EPSG:32749&field=name:string&field=mall:string', 'mal', 'memory')
    pairs, seen, far = {}, {}, []
    for visit in data['visits']:
        key = f"{visit['town']}/{visit['village']}" if visit.get('village') else visit['town']
        pairs[(key, visit['mall'])] = pairs.get((key, visit['mall']), 0) + 1
        seen[key] = seen.get(key, 0) + 1
        far.append(round(origins[key].distance(malls[visit['mall']]) / 1000, 2))
    json.dump(far, open(WORK + '/jarak.json', 'w'))
    for (key, mall), people in pairs.items():
        item = QgsFeature(lines.fields())
        item.setGeometry(QgsGeometry.fromPolylineXY([origins[key], malls[mall]]))
        item.setAttributes([mall, people, origins[key].distance(malls[mall]) / 1000])
        lines.dataProvider().addFeature(item)
    for key, people in seen.items():
        item = QgsFeature(dots.fields())
        item.setGeometry(QgsGeometry.fromPointXY(origins[key]))
        village = '/' in key and not key.startswith('Slawi/')
        item.setAttributes([('Kel. ' if village else '') + key.split('/')[-1], people, int(key.startswith('Slawi/'))])
        dots.dataProvider().addFeature(item)
    for name, point in malls.items():
        item = QgsFeature(places.fields())
        item.setGeometry(QgsGeometry.fromPointXY(point))
        item.setAttributes([data['malls'][name]['label'], name])
        places.dataProvider().addFeature(item)

    def by_mall(symbol):
        return QgsCategorizedSymbolRenderer('mall', [QgsRendererCategory(name, symbol(mall['color']), mall['label']) for name, mall in data['malls'].items()])

    def thicker(color):
        """Makin banyak orang dari tempat yang sama, makin tebal garisnya."""
        symbol = stroke(color, 0.9)
        symbol.symbolLayer(0).setDataDefinedProperty(QgsSymbolLayer.PropertyStrokeWidth, QgsProperty.fromExpression('0.5 + 0.55 * "people"'))
        return symbol

    lines.setRenderer(by_mall(thicker))
    dots.setRenderer(QgsSingleSymbolRenderer(QgsMarkerSymbol.createSimple({'name': 'circle', 'color': '#ffffff', 'outline_color': '#222222', 'outline_width': '0.5', 'size': '2.6'})))
    places.setRenderer(by_mall(lambda color: QgsMarkerSymbol.createSimple({'name': 'square', 'color': color, 'outline_color': '#ffffff', 'outline_width': '0.4', 'size': '3.6'})))
    for layer in (lines, dots, places):
        add(layer)
    inner = {'lines': lines.clone(), 'dots': dots.clone(), 'places': places.clone()}
    for layer in inner.values():
        add(layer)
    dots.setSubsetString('"slawi" = 0')
    labels(dots, '"name"', text(13, True, halo=1), 10, 1.6)
    labels(inner['dots'], 'if("slawi" = 1, "name", \'\')', text(11, True, halo=0.9), 10, 1.6)

    land = rbi('ADMINISTRASI_AR_KECAMATAN', fill('#f7f5ef', '#b9b3a6', '0.2'))
    slawi = rbi('ADMINISTRASI_AR_KECAMATAN', fill('#ffe9a8', '#8a7431', '0.45'), "\"WADMKC\" = 'Slawi'")
    homes = rbi('PERMUKIMAN_AR_25K', fill('#e2ddd2'))
    edges = borders()
    java = add(QgsVectorLayer(os.environ['KABUPATEN'], 'daratan'))
    java.setRenderer(QgsSingleSymbolRenderer(fill('#f7f5ef')))
    ring = rbi('ADMINISTRASI_AR_KECAMATAN', QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#8a7431', 'outline_width': '0.5'}), "\"WADMKC\" = 'Slawi'")
    villages = rbi('ADMINISTRASI_AR_DESAKEL', QgsFillSymbol.createSimple({'color': '0,0,0,0', 'outline_color': '#8a7431', 'outline_width': '0.2', 'outline_style': 'dash'}), "\"WADMKC\" = 'Slawi'")
    big = rbi('JALAN_LN_25K', stroke('#a89f90', 0.35), "\"REMARK\" NOT IN ('Jalan Lokal', 'Jalan Lain', 'Jalan Setapak', 'Jalan Lori')")
    small = rbi('JALAN_LN_25K', stroke('#cdc6b8', 0.16), "\"REMARK\" IN ('Jalan Lokal', 'Jalan Lain')")
    rivers = rbi('SUNGAI_LN_25K', stroke('#a9cfe4', 0.16))
    # Kota Tegal terdiri dari beberapa kecamatan; nama kecamatan lain cukup dari titik asalnya.
    layout = QgsPrintLayout(project)
    layout.initializeDefaults()
    layout.pageCollection().page(0).setPageSize(QgsLayoutSize(320, 180, QgsUnitTypes.LayoutMillimeters))
    side = 98
    middle = QgsPointXY((origins['Bumijawa'].x() + origins['Kota Tegal'].x()) / 2 - 1500, (origins['Bumijawa'].y() + origins['Kota Tegal'].y()) / 2 + 300)
    main_map = picture(layout, [dots, lines, big, ring, edges, homes, slawi, java], 4, 4, 312 - side, 172, middle, 222000)
    x = 4 + 312 - side
    shape(layout, QgsLayoutItemShape.Rectangle, QgsFillSymbol.createSimple({'color': '#ffffff', 'outline_color': '#000000', 'outline_width': '0.3'}), x, 4, side, 172)
    words(layout, 'Mal yang dikunjungi / Mall visited', x + 5, 8, side - 8, 8, 14, True)
    for i, mall in enumerate(data['malls'].values()):
        shape(layout, QgsLayoutItemShape.Rectangle, fill(mall['color']), x + 5, 18.5 + i * 8.5, 9, 5)
        words(layout, mall['label'], x + 17, 17.4 + i * 8.5, side - 20, 8, 14)
    shape(layout, QgsLayoutItemShape.Ellipse, QgsFillSymbol.createSimple({'color': '#ffffff', 'outline_color': '#222222', 'outline_width': '0.5'}), x + 7.7, 45, 3.6, 3.6)
    words(layout, 'Asal pengunjung / Visitor origin', x + 17, 43, side - 20, 8, 14)
    shape(layout, QgsLayoutItemShape.Rectangle, QgsFillSymbol.createSimple({'color': '#ffe9a8', 'outline_color': '#8a7431', 'outline_width': '0.45'}), x + 5, 53, 9, 5)
    words(layout, 'Kecamatan Slawi / Slawi District', x + 17, 51.8, side - 20, 8, 14)
    near = QgsGeometry.unaryUnion([QgsGeometry.fromPointXY(point) for key, point in origins.items() if key.startswith('Slawi/')] + [QgsGeometry.fromPointXY(point) for point in malls.values()]).boundingBox()
    zoom = picture(layout, [inner['dots'], inner['places'], inner['lines'], ring, villages, big, small, homes, slawi, land], x + 4, 62, side - 8, 82, near.center(), 52000)
    ruler(layout, zoom, x + 4, 63, 0.5, 11)
    ruler(layout, main_map, 6, 158, 5, 15)
    arrow = QgsLayoutItemPicture(layout)
    arrow.setPicturePath(QgsApplication.pkgDataPath() + '/svg/arrows/NorthArrow_02.svg')
    put(layout, arrow, x + side - 19, 148, 15, 15)
    words(layout, 'Asal: titik tengah kelurahan/kecamatan\nOrigins: village or district centroids\nPeta dasar / Base map: RBI 1:25.000,\nBadan Informasi Geospasial', x + 5, 149, side - 22, 26, 10.5)
    settings = QgsLayoutExporter.ImageExportSettings()
    settings.dpi = 254
    settings.generateWorldFile = False
    note('peta', QgsLayoutExporter(layout).exportToImage(f'{WORK}/peta.png', settings))


def run():
    code = 0
    try:
        main()
    except Exception:
        note(traceback.format_exc())
        code = 1
    log.close()
    os._exit(code)


run()
