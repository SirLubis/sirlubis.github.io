"""Membuat gambar Peta Rawan Banjir langsung di QGIS, dari salinan proyek dan data tugasnya.

Dijalankan oleh scripts/peta-banjir.mjs. Yang dihasilkan: dua potret jendela QGIS (peta hasil Union dan tabel
atributnya) dan tiga lembar Print Layout (peta utama, tiga faktor, dan uji bobot).
"""
import os
import traceback

from qgis.core import *
from qgis.PyQt.QtCore import QCoreApplication, QRectF, Qt, QTimer
from qgis.PyQt.QtGui import QColor, QFont
from qgis.PyQt.QtWidgets import QDockWidget
from qgis.utils import iface

WORK = os.environ['BANJIR']
RBI = WORK + '/proyek/KotaDepok/RBI25K_KOTA_DEPOK_KUGI50_20221231.gdb'
CLASSES = [('Sangat Rawan', '#d7402b', 'Sangat rawan / Highly prone'), ('Rawan', '#f6b26b', 'Rawan / Prone'), ('Cukup Rawan', '#fdeebe', 'Cukup rawan / Fairly prone')]
BLUES = ['#deebf7', '#9ecae1', '#3182bd']
log = open(WORK + '/qgis.log', 'w', encoding='utf8')
UTM = QgsCoordinateReferenceSystem('EPSG:32748')


def note(*words):
    print(*words, file=log, flush=True)


def fill(color, line='0,0,0,0', width='0'):
    return QgsFillSymbol.createSimple({'color': color, 'outline_color': line, 'outline_width': width, 'outline_style': 'no' if width == '0' else 'solid'})


def seamless(color):
    return fill(color, color, '0.1')


def categories(layer, field, rows):
    layer.setRenderer(QgsCategorizedSymbolRenderer(field, [QgsRendererCategory(value, seamless(color), label) for value, color, label in rows]))


def clone(layer, name):
    copy = layer.clone()
    copy.setName(name)
    copy.setLabelsEnabled(False)
    QgsProject.instance().addMapLayer(copy, False)
    return copy


def moved(layer, name, east=-80, north=-220):
    """Data praktikumnya tergeser terhadap peta RBI. Angka ini membuat batas wilayahnya paling pas."""
    import processing

    out = processing.run('native:translategeometry', {'INPUT': layer, 'DELTA_X': east, 'DELTA_Y': north, 'OUTPUT': 'memory:'})['OUTPUT']
    out.setName(name)
    QgsProject.instance().addMapLayer(out, False)
    return out


def dissolve(layer, name):
    import processing

    out = processing.run('native:dissolve', {'INPUT': processing.run('native:buffer', {'INPUT': layer, 'DISTANCE': 0.5, 'DISSOLVE': True, 'OUTPUT': 'memory:'})['OUTPUT'], 'OUTPUT': 'memory:'})['OUTPUT']
    out.setName(name)
    out.setRenderer(QgsSingleSymbolRenderer(fill('0,0,0,0', '#3b3b3b', '0.35')))
    QgsProject.instance().addMapLayer(out, False)
    return out


def line(name, color, width, only=''):
    layer = QgsVectorLayer(f'{RBI}|layername={name}' + (f'|subset={only}' if only else ''), name)
    layer.setRenderer(QgsSingleSymbolRenderer(QgsLineSymbol.createSimple({'color': color, 'width': str(width), 'capstyle': 'round', 'joinstyle': 'round'})))
    QgsProject.instance().addMapLayer(layer, False)
    note(name, layer.isValid(), layer.featureCount())
    return layer


def area(name, color):
    layer = QgsVectorLayer(f'{RBI}|layername={name}', name)
    layer.setRenderer(QgsSingleSymbolRenderer(fill(color)))
    QgsProject.instance().addMapLayer(layer, False)
    return layer


def font(size, bold=False):
    out = QFont('Arial')
    out.setPointSizeF(size)
    out.setBold(bold)
    return out


def text(size, bold=False, color='#222222', halo=False):
    out = QgsTextFormat()
    out.setFont(font(size, bold))
    out.setSize(size)
    out.setColor(QColor(color))
    if halo:
        buffer = QgsTextBufferSettings()
        buffer.setEnabled(True)
        buffer.setSize(0.8)
        out.setBuffer(buffer)
    return out


def put(layout, item, x, y, w, h):
    layout.addLayoutItem(item)
    item.attemptMove(QgsLayoutPoint(x, y, QgsUnitTypes.LayoutMillimeters))
    item.attemptResize(QgsLayoutSize(w, h, QgsUnitTypes.LayoutMillimeters))
    return item


def words(layout, value, x, y, w, h, size, bold=False, center=False):
    item = QgsLayoutItemLabel(layout)
    item.setText(value)
    item.setTextFormat(text(size, bold))
    if center:
        item.setHAlign(Qt.AlignHCenter)
    return put(layout, item, x, y, w, h)


def page():
    layout = QgsPrintLayout(QgsProject.instance())
    layout.initializeDefaults()
    layout.pageCollection().page(0).setPageSize(QgsLayoutSize(320, 180, QgsUnitTypes.LayoutMillimeters))
    return layout


def picture(layout, layers, x, y, w, h, extent, grid=0):
    item = QgsLayoutItemMap(layout)
    put(layout, item, x, y, w, h)
    item.setCrs(UTM)
    item.setLayers(layers)
    item.setKeepLayerSet(True)
    item.zoomToExtent(extent)
    item.setFrameEnabled(True)
    item.setFrameStrokeWidth(QgsLayoutMeasurement(0.3))
    if grid:
        lines = item.grid()
        lines.setEnabled(True)
        lines.setIntervalX(grid)
        lines.setIntervalY(grid)
        lines.setStyle(QgsLayoutItemMapGrid.FrameAnnotationsOnly)
        lines.setFrameStyle(QgsLayoutItemMapGrid.Zebra)
        lines.setFrameWidth(1.4)
        lines.setAnnotationEnabled(True)
        lines.setAnnotationPrecision(0)
        lines.setAnnotationTextFormat(text(8, color='#444444'))
        for side in (QgsLayoutItemMapGrid.Left, QgsLayoutItemMapGrid.Right):
            lines.setAnnotationDirection(QgsLayoutItemMapGrid.Vertical, side)
        lines.setAnnotationDisplay(QgsLayoutItemMapGrid.HideAll, QgsLayoutItemMapGrid.Right)
        lines.setAnnotationDisplay(QgsLayoutItemMapGrid.HideAll, QgsLayoutItemMapGrid.Top)
    return item


def legend(layout, layer, map_item, x, y, w, h, size, title=''):
    item = QgsLayoutItemLegend(layout)
    item.setAutoUpdateModel(False)
    root = item.model().rootGroup()
    root.removeAllChildren()
    QgsLegendRenderer.setNodeLegendStyle(root.addLayer(layer), QgsLegendStyle.Hidden)
    item.setTitle(title)
    for style, points, bold in ((QgsLegendStyle.Title, size + 1, True), (QgsLegendStyle.SymbolLabel, size, False)):
        item.rstyle(style).setTextFormat(text(points, bold))
    item.setSymbolWidth(size * 0.62)
    item.setSymbolHeight(size * 0.36)
    item.setLinkedMap(map_item)
    put(layout, item, x, y, w, h)
    item.adjustBoxSize()
    return item


def panel(layout, x, y, w, h):
    shape = QgsLayoutItemShape(layout)
    shape.setShapeType(QgsLayoutItemShape.Rectangle)
    shape.setSymbol(fill('#ffffff', '#000000', '0.3'))
    put(layout, shape, x, y, w, h)


def ruler(layout, map_item, x, y, step=1):
    item = QgsLayoutItemScaleBar(layout)
    item.setStyle('Single Box')
    item.setLinkedMap(map_item)
    item.setUnits(QgsUnitTypes.DistanceKilometers)
    item.setUnitLabel('km')
    item.setNumberOfSegments(2)
    item.setNumberOfSegmentsLeft(0)
    item.setUnitsPerSegment(step)
    item.setHeight(2)
    item.setTextFormat(text(17))
    put(layout, item, x, y, 60, 14)
    item.update()


def arrow(layout, x, y, size):
    item = QgsLayoutItemPicture(layout)
    item.setPicturePath(QgsApplication.pkgDataPath() + '/svg/arrows/NorthArrow_02.svg')
    put(layout, item, x, y, size, size)


def export(layout, name):
    settings = QgsLayoutExporter.ImageExportSettings()
    settings.dpi = 254
    note(name, QgsLayoutExporter(layout).exportToImage(f'{WORK}/{name}.png', settings))


def window():
    """Potret jendela QGIS: peta hasil Union, lalu tabel atributnya."""
    project = QgsProject.instance()
    main = iface.mainWindow()
    for dock in main.findChildren(QDockWidget):
        if dock.windowTitle() == 'Browser':
            dock.hide()
    main.showNormal()
    main.resize(1200, 675)
    union = project.mapLayersByName('Union_Rawan_Banjir')[0]
    iface.setActiveLayer(union)
    canvas = iface.mapCanvas()
    # Ukuran jendelanya baru berlaku setelah beberapa putaran, jadi letak petanya diatur sesudahnya.
    for _ in range(3):
        for _ in range(20):
            QCoreApplication.processEvents()
        box = union.extent()
        box.scale(1.05)
        canvas.setExtent(box)
        canvas.refresh()
        canvas.waitWhileRendering()
    iface.messageBar().clearWidgets()
    main.statusBar().clearMessage()
    note('jendela', main.grab().save(WORK + '/jendela.png'))

    config = union.attributeTableConfig()
    config.update(union.fields())
    order = ['LERENG', 'SKOR_LE', 'distance', 'SKOR_SU', 'LANDUSE', 'SKOR_LA', 'TOTAL_SKOR', 'KRW_BANJIR']
    columns = {column.name: column for column in config.columns()}
    for name, column in columns.items():
        column.hidden = name not in order
        column.width = 128 if name in ('LANDUSE', 'KRW_BANJIR') else 104
    config.setColumns([columns[name] for name in order] + [column for name, column in columns.items() if name not in order])
    # Mulai dari baris yang ketiga faktornya terisi.
    config.setSortExpression('if("LERENG" IS NOT NULL AND "LANDUSE" IS NOT NULL AND to_int("distance") > 0, ($id * 7919) % 1175, 100000 + $id)')
    config.setSortOrder(Qt.AscendingOrder)
    union.setAttributeTableConfig(config)
    table = iface.showAttributeTable(union)
    table.showNormal()
    table.setMinimumSize(916, 515)
    table.resize(916, 515)
    for _ in range(60):
        QCoreApplication.processEvents()
    note('tabel', table.grab().save(WORK + '/tabel.png'), table.windowTitle())
    table.close()


def main():
    project = QgsProject.instance()
    project.setBadLayerHandler(QgsProjectBadLayerHandler())
    note('proyek', project.read(WORK + '/proyek/Tugas Olah Data Pekan 7.qgs'))
    for layer in list(project.mapLayers().values()):
        if not layer.isValid():
            project.removeMapLayer(layer.id())
    window()

    import sys
    sys.path.append(QgsApplication.pkgDataPath() + '/python/plugins')
    import processing
    from processing.core.Processing import Processing
    Processing.initialize()

    named = {name: project.mapLayersByName(name)[0] for name in ('Union_Rawan_Banjir', 'Lereng_Panmas_Clip', 'Sungai_Buffer_Clip', 'Landuse_Panmas_Clip')}
    result = moved(named['Union_Rawan_Banjir'], 'hasil')
    edge = dissolve(result, 'batas')
    districts = clone(next(layer for layer in project.mapLayers().values() if 'KECAMATAN' in layer.name()), 'kecamatan')
    districts.setRenderer(QgsSingleSymbolRenderer(fill('0,0,0,0', '#777777', '0.25')))
    districts.renderer().symbol().symbolLayer(0).setStrokeStyle(Qt.DashLine)
    names = QgsPalLayerSettings()
    names.fieldName = 'NAMOBJ'
    names.setFormat(text(15, color='#333333', halo=True))
    districts.setLabeling(QgsVectorLayerSimpleLabeling(names))
    districts.setLabelsEnabled(True)
    rivers = [line('SUNGAI_LN_25K', '#5b9fd0', 0.28), line('IRIGASI_LN_25K', '#5b9fd0', 0.2)]
    water = [area('SUNGAI_AR_25K', '#a6cfe8'), area('DANAU_AR_25K', '#a6cfe8')]
    roads = line('JALAN_LN_25K', '#d5d1cb', 0.18)
    ground = rivers + water + [roads]

    box = result.extent()
    middle = box.center()

    def around(width, height, scale):
        return QgsRectangle(middle.x() - width * scale / 2000, middle.y() - height * scale / 2000, middle.x() + width * scale / 2000, middle.y() + height * scale / 2000)

    # Peta utama dan uji bobot memakai tata letak yang sama.
    test = clone(result, 'uji')
    width = (3 - 1 / 3) / 3
    high = [f'({a}*to_int("SKOR_LE")+{b}*to_int("SKOR_SU")+{c}*to_int("SKOR_LA") > {1 / 3 + 2 * width})' for a, b, c in ((1 / 3, 1 / 3, 1 / 3), (0.5, 0.25, 0.25), (0.25, 0.5, 0.25), (0.25, 0.25, 0.5))]
    often = '+'.join(f'to_int({rule})' for rule in high)
    categories(test, f'CASE WHEN {often} = 4 THEN 2 WHEN {often} > 0 THEN 1 ELSE 0 END', [(2, '#8c2d5a', '4 dari 4 / 4 of 4'), (1, '#e3a6c0', '1–3 dari 4 / 1–3 of 4'), (0, '#f8f1f4', 'Tidak pernah / Never')])
    categories(result, 'KRW_BANJIR', CLASSES)
    for layer, name, title in ((result, 'utama', 'Kelas kerawanan'), (test, 'bobot', 'Sangat rawan pada')):
        layout = page()
        size = (306, 165)
        extent = around(*size, 54000)
        extent = QgsRectangle(extent.xMinimum() + 2300, extent.yMinimum(), extent.xMaximum() + 2300, extent.yMaximum())
        map_item = picture(layout, [districts, edge] + rivers + [layer] + water + [roads], 9, 5, *size, extent, 2000)
        panel(layout, 229, 5, 86, 40)
        legend(layout, layer, map_item, 231, 7, 82, 36, 15, title)
        panel(layout, 229, 134, 86, 36)
        ruler(layout, map_item, 231, 136)
        arrow(layout, 295, 137, 17)
        words(layout, 'Peta dasar / Base map: RBI 1:25.000,\nBadan Informasi Geospasial', 233, 157, 80, 12, 12)
        export(layout, name)

    # Tiga faktor dengan kelas aslinya. Makin tinggi skornya, makin tua warnanya.
    layout = page()
    outline = dissolve(named['Union_Rawan_Banjir'], 'batas-asli')
    middle = named['Union_Rawan_Banjir'].extent().center()
    for i, (name, field, score, title) in enumerate((('Lereng_Panmas_Clip', 'LERENG', 'SKOR_LE', 'Lereng / Slope'), ('Sungai_Buffer_Clip', 'distance', 'SKOR_SU', 'Jarak sungai / River distance'), ('Landuse_Panmas_Clip', 'LANDUSE', 'SKOR_LA', 'Penggunaan lahan / Land use'))):
        layer = clone(named[name], name + ' faktor')
        rows = sorted({(int(round(float(item[score]))), str(item[field]), item[field]) for item in layer.getFeatures()}, reverse=True)
        note(title, rows)
        categories(layer, f'to_int("{score}")', [(value, BLUES[value - 1], str(value)) for value in (3, 2, 1)])
        x = 5 + i * 105
        picture(layout, [outline, layer], x, 17, 100, 138, around(100, 138, 88000))
        words(layout, title, x, 6, 100, 10, 14, True, True)
    words(layout, 'Skor / Score', 88, 163, 40, 10, 16, True)
    for i, (color, value) in enumerate(zip(BLUES, '123')):
        shape = QgsLayoutItemShape(layout)
        shape.setShapeType(QgsLayoutItemShape.Rectangle)
        shape.setSymbol(fill(color, '#555555', '0.2'))
        put(layout, shape, 134 + i * 28, 162, 12, 8)
        words(layout, value, 148 + i * 28, 163, 10, 10, 16)
    export(layout, 'faktor')


def run():
    code = 0
    try:
        main()
    except Exception:
        note(traceback.format_exc())
        code = 1
    log.close()
    os._exit(code)


QTimer.singleShot(1500, run)
