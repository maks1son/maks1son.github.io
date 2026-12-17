import test from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { LIMITS, parseCell, makeSheet, makeBook, readSelection, coveredCell, headerAt, headerUnit,
  coordinate, appendSheet, adjustGrid, mergeNext } from '../src/night/calc17/import-values.js'
import { parseTextTable, readOffice } from '../src/night/calc17/import-office.js'
import { textTables } from '../src/night/calc17/import-geometry.js'
import { tableHtml, editorHtml, frame } from '../src/night/calc17/import-view.js'

test('E / знак, локаль и масштаб не выводятся из величины', () => {
  for (const [raw, expected, unit] of [
    ['−6,5 %',-6.5,'%'],['− 7 %',-7,'%'],['+0,1%',.1,'%'],['0,94',.94,''],
    ['0.94 коэф.',.94,'коэф.'],['−1\u202f234,56 руб./кв. м',-1234.56,'₽/м²'],
    ['2 500 ₽',2500,'₽'],['500 рублей за м²',500,'₽/м²'],['0',0,''],['0%',0,'%'],
    ['.5 %†',.5,'%'],['+100 ₽/м2',100,'₽/м²'],['2,0 ×',2,'коэф.'],
  ]) {
    const v = parseCell(raw)
    assert.deepEqual([v.kind,v.value,v.unit,v.verified],['number',expected,unit,false],raw)
    assert.equal(v.mean,null)
  }
  assert.equal(parseCell('−12%*').footnote,'*')
  assert.equal(parseCell('8%', 'коэф.').kind,'invalid')
  assert.equal(parseCell('0,94','коэф.').unit,'коэф.')
  assert.equal(parseCell('0,94','%').value,.94)
})

test('E / пропуск, н/д и запрет применения не превращаются в ноль', () => {
  for (const [kind, list] of Object.entries({
    blank:['', null, ' \n '], dash:['—','-','−','–'], missing:['н. д.','н/д','N/A','нет данных'],
    na:['не применимо','н/п'], formula:['=5-3','+SUM(A1)','@link','-cmd'],
    text:['1.3.2024','12 34','6% → 7%','2022 г.','0O,94','1e99','Infinity','1—3,5]','[2;3','[4;3)%','8 % руб.'],
  })) {
    for (const raw of list) {
      const cell = parseCell(raw)
      assert.equal(cell.kind, kind, String(raw))
      assert.ok(cell.issue && !cell.verified)
      assert.deepEqual([cell.value,cell.min,cell.mean,cell.max],[null,null,null,null])
    }
  }
})

test('E / интервалы читаются без вычисления середины', () => {
  for (const [raw, lower, upper, unit] of [
    ['4–8%',4,8,'%'], ['−8…−2 %',-8,-2,'%'], ['−8% – −2%',-8,-2,'%'],
    ['от -1,5 до +2,5%',-1.5,2.5,'%'], ['[0,82;1,2]',.82,1.2,''],['[-3; 0] %',-3,0,'%'],
    ['−100–200 руб./м²',-100,200,'₽/м²'], ['0..1',0,1,''],
  ]) {
    const result = parseCell(raw)
    assert.deepEqual([result.kind,result.min,result.mean,result.max,result.value,result.unit],
      ['range',lower,null,upper,null,unit],raw)
  }
  assert.equal(parseCell('8–2%').kind,'invalid')
  assert.equal(parseCell('2%–6 ₽').kind,'invalid')
})

const grid = () => makeSheet({ name:'Тест', page:'14', method:'pdf', headerRows:2, rows:[
  ['Группа','Поправка, %','',''],['','Мин.','Среднее','Максимум'],['А','−8','−5','−2'],
  ['Б','0','','4'],['В','1','0','2'],['Г','0','—','9'],
], merges:[[0,0,1,0],[0,1,0,3]] })

test('E / объединённая шапка сохраняет единицы, границы и исходные адреса', () => {
  const s = grid()
  assert.equal(headerAt(s,2),'Поправка, % / Среднее')
  assert.equal(headerUnit(headerAt(s,2)),'%')
  assert.equal(headerUnit('Сумма, ₽/м²'),'₽/м²')
  assert.equal(headerUnit('Коэффициент, %'),'conflict')
  assert.deepEqual(coveredCell(s,1,0),[0,0,1,0])
  const v = readSelection(s,2,2,{interval:true})
  assert.deepEqual([v.value,v.min,v.mean,v.max,v.unit,v.column,v.row,v.page,v.table,v.address],
    [null,-8,-5,-2,'%','B3, C3, D3','А · 3','14','Тест','C3'])
  const single = readSelection(s,2,2)
  assert.deepEqual([single.value,single.min,single.mean,single.max],[-5,null,null,null])
  assert.equal(readSelection(s,3,1,{interval:true}).mean,null)
  assert.equal(readSelection(s,3,1).value,0)
  assert.throws(()=>readSelection(s,4,1,{interval:true}),/среднее/)
  assert.throws(()=>readSelection(s,5,1,{interval:true}),/единицы/)
  assert.throws(()=>readSelection(s,1,2),/заголовок/)
  assert.throws(()=>readSelection(s,2,0),/подпись/)
  assert.throws(()=>readSelection(s,2,2,{unit:'коэф.'}),/единицы/)
  assert.equal(coordinate(999,127),'DX1000')
})

test('E / нельзя собрать один интервал из чужих колонок или разных единиц', () => {
  const mixed = makeSheet({rows:[['Класс','Мин. %','Макс. ₽'],['Б','5','10']]})
  assert.throws(()=>readSelection(mixed,1,1,{interval:true}), /единицы/)
  const repeated = makeSheet({rows:[['Класс','Мин. %','Макс. %','Мин. %','Макс. %'],['Б','2','5','3','6']]})
  assert.throws(()=>readSelection(repeated,1,2,{interval:true}), /Несколько/)
  const other = makeSheet({rows:[['Класс','Мин. %','Макс. %','Количество'],['Б','5','10','9']]})
  assert.throws(()=>readSelection(other,1,3,{interval:true}),/Выберите/)
})

test('E / Excel, Word и PDF: продолжение не подменяет страницу или номер строки', () => {
  const first = grid()
  const next = makeSheet({...grid(), name:'Продолжение', page:'15',notes:'* Исключить подвалы'})
  const result = appendSheet(first,next,true)
  assert.equal(result.rows.length,10)
  assert.equal(result.merges.length,2)
  assert.equal(result.notes,'* Исключить подвалы')
  const data = readSelection(result,6,3)
  assert.deepEqual([data.value,data.page,data.table,data.address,data.row],[-2,'15','Продолжение','D3','А · 3'])
  const noPage = appendSheet(first,makeSheet({...next,page:''}),true)
  assert.equal(readSelection(noPage,6,2).page,'')
  assert.throws(()=>appendSheet(first,makeSheet({rows:[['a','b']]})), /выровняйте/)
  const crossing = makeSheet({...next, headerRows:1})
  assert.throws(()=>appendSheet(first,crossing,true),/заголовок/)
  const reread = makeBook(JSON.parse(JSON.stringify([result])))
  assert.equal(readSelection(reread.sheets[0],6,3).table,'Продолжение')
  assert.equal(reread.verified,false)
})

test('E / структурная правка сдвигает редактор, но не адрес оригинала', () => {
  const source = grid()
  const row = adjustGrid(source,2,1,'row')
  const col = adjustGrid(row,4,0,'column')
  assert.equal(col.rows[4][2],'0')
  assert.equal(readSelection(col,4,2).address,'B4')
  col.rows[3][1] = '+3%'
  assert.match(readSelection(col,3,1).address,/вручную/)
  assert.equal(source.rows.length,6)
  assert.equal(source.rows[0].length,4)
  assert.deepEqual(adjustGrid(adjustGrid(col,4,1,'column',true),3,1,'row',true).rows,source.rows)
  assert.throws(()=>adjustGrid(source,0,0,'row',true), /разделите/)
  assert.throws(()=>mergeNext(source,2,1,'right'),/скрывает данные/)
  const merged = mergeNext(source,3,1,'right')
  assert.deepEqual(coveredCell(merged,3,2),[3,1,3,2])
  assert.throws(()=>mergeNext(merged,3,2,'right'),/скрывает данные/)
  assert.throws(()=>adjustGrid(makeSheet({rows:[['1']]}),0,0,'column',true),/хотя бы одна/)
})

test('E / ограничения размера, скрытые объединением значения и наложения', () => {
  assert.throws(()=>makeBook([]))
  assert.throws(()=>makeSheet({rows:Array(LIMITS.rows+1).fill(['1'])}))
  assert.throws(()=>makeSheet({rows:[Array(129).fill('1')]}))
  assert.throws(()=>makeSheet({rows:[['a'.repeat(LIMITS.cell+1)]]}))
  assert.throws(()=>makeBook(Array(2).fill({rows:Array(130).fill(Array(100).fill(''))})))
  for (const merges of [[[0,0,1,1]], [[0,0,0,1],[0,1,0,2]], [[0,0,0,5]], [[-1,0,0,0]], [[0,.5,0,1]]])
    assert.throws(()=>makeSheet({rows:[['Заголовок','',''],['Б','2','5']],merges}))
})

test('E / буфер и текстовые файлы: кавычки, текст, разреженные строки и запятые', async () => {
  const source = '\uFEFF"Зона; условие";"Коэффициент";"Примечание"\r\n"Сектор ""А""";0,93;"строка\nномер 2"\r\nБ;;'
  const rows = parseTextTable(source).sheets[0].rows
  assert.deepEqual(rows,[['Зона; условие','Коэффициент','Примечание'],['Сектор "А"','0,93','строка\nномер 2'],['Б','','']])
  assert.deepEqual(parseTextTable('0,85\n1,00').sheets[0].rows,[['0,85'],['1,00']])
  assert.deepEqual(parseTextTable('Поправка, %\n−1,20\n+0,70').sheets[0].rows,[['Поправка, %'],['−1,20'],['+0,70']])
  assert.deepEqual(parseTextTable('a,b\n"c","0,93"').sheets[0].rows,[['a','b'],['c','0,93']])
  assert.deepEqual(parseTextTable('Зона\t%\nВ\t[2;3] %').sheets[0].rows[1],['В','[2;3] %'])
  assert.deepEqual(parseTextTable('Зона | %\nГ | 4,5').sheets[0].rows[1],['Г','4,5'])
  assert.throws(()=>parseTextTable('a;b\n"незакрыто;3'),/кавычк/)
  const parsed = await readOffice(new File([source],'пример.csv'))
  assert.equal(parsed.sourceName,'пример.csv')
  assert.deepEqual(parsed.sheets[0].rows,rows)
})

test('E / PDF-текст: подпись, две таблицы, разрыв колонки, примечание', () => {
  const words = []
  const line = (y,...runs) => runs.forEach((text,i)=>{
    if (text) words.push({text,left:10+i*110,right:10+i*110+text.length*5,y,height:10})
  })
  line(5,'Таблица 1')
  line(19,'Зона','Мин. %','Среднее','Макс. %')
  line(33,'А','−5%','','+1%')
  line(47,'Б','−2%','0%','+2%')
  line(61,'* Ограничение')
  line(120,'Таблица 2')
  line(134,'Зона','Коэф.')
  line(148,'А','0.92')
  const result = textTables([...words].reverse(),17)
  assert.equal(result.length,2)
  assert.deepEqual(result[0].rows[1],['А','−5%','','+1%'])
  assert.equal(result[0].notes,'* Ограничение')
  assert.equal(result[0].name,'Таблица 1')
  assert.equal(result[1].page,'17')
  assert.equal(result[1].rows[1][1],'0.92')
  assert.deepEqual(textTables([{text:'broken',height:0}]),[])
  assert.throws(()=>textTables(Array(50001).fill({})))
})

test('E / текстовый PDF: отступ сноски сохраняется отдельно, пустые клетки не исчезают', () => {
  const items = []
  const cell = (y, left, right, text) => items.push({y,left,right,text,height:13.5})
  for (const [index,values] of [['Объект','Процент','Коэффициент'],['Группа A','−11,25%','0,8875'],
    ['Группа B','0%','1,00'],['Группа C','+8,33%','1,0833']].entries()) {
    values.forEach((v,i) => cell(30 + index * 34.5,15.75 + i*170,75+i*170,v))
  }
  const before = items.map(row=>({...row}))
  cell(30+4*34.5,15.75,295,'Для группы нужны отдельные данные.')
  cell(30+5*34.5,6,273.5,'Процент и коэффициент — альтернативы.')
  const [table] = textTables(items)
  assert.deepEqual(table.rows.map(row=>row[0]),['Объект','Группа A','Группа B','Группа C','Для группы нужны отдельные данные.'])
  assert.deepEqual(table.rows.at(-1).slice(1),['',''])
  assert.equal(table.notes,'Процент и коэффициент — альтернативы.')
  assert.deepEqual(textTables(before)[0].notes,'')
})

test('E / вредный текст не становится HTML, формулой или активной ссылкой', () => {
  const payload = '"><img src=x onerror="bad()"><script>x</script>'
  const sheet = makeSheet({rows:[[payload,'¤'],['=1+1','+2']],notes:payload,name:payload})
  const book = makeBook([sheet])
  for (const html of [tableHtml(sheet,[1,1]), editorHtml(book,true,'',false),editorHtml(book,false,'',false)]) {
    assert.doesNotMatch(html,/<(?:img|script|a)\b/i)
    assert.match(html,/&lt;img/)
  }
  assert.doesNotMatch(frame(true), /type="file"/)
  assert.throws(()=>readSelection({...sheet,labelColumn:-1,headerRows:1},1,0),/Формула/)
})

test('E / файлы: до чтения XML отбрасываем макросы, внешние сущности и отмену', async () => {
  const fakeDoc = async parts => {
    const zip = new JSZip()
    for (const [path,body] of Object.entries(parts)) zip.file(path,body)
    return new File([await zip.generateAsync({type:'uint8array'})],'тест.docx')
  }
  const macro = await fakeDoc({'word/vbaProject.bin':'x','word/document.xml':'<doc/>'})
  await assert.rejects(readOffice(macro),/Макросы/)
  const dtd = await fakeDoc({'word/document.xml':'<!DOCTYPE doc><doc/>'})
  await assert.rejects(readOffice(dtd),/XML/)
  await assert.rejects(readOffice(new File(['x'],'тест.xlsm')), /Поддерживаются/)
  await assert.rejects(readOffice({name:'big.docx',size:32*1024*1024+1}),/32 МБ/)
  await assert.rejects(readOffice(macro,AbortSignal.abort()),{name:'AbortError'})
})

test('E / индекс: уровень, а не изменение цены, база не выводится из записи', () => {
  for (const header of ['Индекс','Индексы цен','Уровень индекса, %']) {
    assert.equal(headerUnit(header),'индекс')
    const s=makeSheet({rows:[['Период',header],['Октябрь','108,0%']]})
    const v=readSelection(s,1,1)
    assert.deepEqual([v.value,v.unit,v.verified],[108,'индекс',false])
    assert.equal(v.analogValue,undefined)
    assert.throws(()=>readSelection(s,1,1,{unit:'%'}),/единицы/)
  }
  const s=makeSheet({name:'Индексы цен / индекс',rows:[['Период','Район А'],['Октябрь','108,0'],['Май','0'],['Март','91–100']]})
  assert.equal(readSelection(s,1,1).unit,'')
  assert.equal(readSelection(s,1,1,{unit:'индекс'}).value,108)
  assert.throws(()=>readSelection(s,2,1,{unit:'индекс'}),/Индекс/)
  assert.throws(()=>readSelection(s,3,1,{unit:'индекс'}),/Индекс/)
})
