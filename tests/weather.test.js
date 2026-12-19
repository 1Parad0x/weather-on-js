const { test } = require('node:test')
const assert = require('node:assert/strict')
const { normalize, localDate, cities, forecast, request, latestOnly } = require('../weather')
const fixture = require('./forecast.json')

test('keeps city wall times across DST and a different browser day', () => {
    process.env.TZ = 'America/Los_Angeles'
    const data = normalize(fixture)
    assert.equal(localDate(data.observed, 'en'), 'March 29, 2026')
    assert.deepEqual([data.time, data.sunrise, data.sunset], ['00:15', '06:35', '19:18'])
    assert.deepEqual([data.min, data.temperature, data.max, data.wind], [-7, 0, 3, 18])
})

test('converts only m/s and clears unknown conditions and missing sunlight', () => {
    const data = structuredClone(fixture)
    data.current.wind_speed_10m = 5
    data.current_units.wind_speed_10m = 'm/s'
    data.current.weather_code = 1000
    data.daily.sunset = [null]
    const { wind, icon, sunset } = normalize(data)
    assert.deepEqual([wind, icon, sunset], [18, 'weather', '—'])
    data.current.temperature_2m = null
    assert.throws(() => normalize(data))
    assert.throws(() => normalize({}))
})

test('encodes place names and distinguishes an empty result from bad data', async t => {
    await assert.rejects(cities('   '), /empty/)
    const fetch = t.mock.method(global, 'fetch', async url => {
        assert.equal(url.searchParams.get('name'), 'Žilina & Киев')
        return Response.json({ generationtime_ms: 1 })
    })
    assert.deepEqual(await cities(' Žilina & Киев ', 'en'), [])
    fetch.mock.mockImplementation(async () => Response.json({ results: [{}] }))
    await assert.rejects(cities('city'), /invalid/)
})

test('reports rate limits, server errors, invalid JSON, network loss and timeout', async t => {
    const load = () => request('https://example.test', {}, 10)
    const fetch = t.mock.method(global, 'fetch', async () => new Response('', { status: 429 }))
    await assert.rejects(load(), /limit/)
    fetch.mock.mockImplementation(async () => new Response('', { status: 503 }))
    await assert.rejects(load(), /service/)
    fetch.mock.mockImplementation(async () => new Response('bad'))
    await assert.rejects(load(), SyntaxError)
    fetch.mock.mockImplementation(async () => { throw TypeError() })
    await assert.rejects(load(), /offline/)
    fetch.mock.mockImplementation((url, { signal }) => require('node:timers/promises').setTimeout(100, null, { signal }))
    await assert.rejects(load(), /timeout/)
})

test('late results cannot overwrite a newer search', async () => {
    const run = latestOnly()
    const shown = []
    const slow = Promise.withResolvers()
    const old = run(() => slow.promise, value => shown.push(value), assert.fail)
    await run(() => 'new', value => shown.push(value), assert.fail)
    slow.resolve('old')
    await old
    assert.deepEqual(shown, ['new'])
})

test('distinguishes thunderstorms, showers and unknown weather in both languages', () => {
    const data = structuredClone(fixture)
    for (const [code, en, ru] of [
        [2, 'Partly cloudy', 'Переменная облачность'],
        [45, 'Fog', 'Туман'],
        [66, 'Freezing rain', 'Ледяной дождь'],
        [81, 'Rain showers', 'Ливень'],
        [86, 'Snow showers', 'Снежные заряды'],
        [95, 'Thunderstorm', 'Гроза'],
        [99, 'Thunderstorm with hail', 'Гроза с градом'],
        [123, 'Conditions unavailable', 'Нет данных о погоде']
    ]) {
        data.current.weather_code = code
        assert.deepEqual(normalize(data).condition, { en, ru })
    }
})

test('rejects invalid dates and malformed sunlight fields but accepts missing polar times', () => {
    const data = structuredClone(fixture)
    delete data.daily.sunrise
    assert.equal(normalize(data).sunrise, '—')
    data.daily.sunset = 123
    assert.throws(() => normalize(data), /invalid/)
    data.daily.sunset = [null]
    for (const day of ['2026-02-29', '2026-13-40', null]) {
        data.daily.time = [day]
        assert.throws(() => normalize(data), /invalid/)
    }
})

test('rejects malformed city results before offering a choice', async t => {
    const fetch = t.mock.method(global, 'fetch')
    for (const place of [null, { name: 'City', latitude: 0, longitude: 0, country: {} }]) {
        fetch.mock.mockImplementation(async () => Response.json({ results: [place] }))
        await assert.rejects(cities('city', 'en'), /invalid/)
    }
})

test('a late error cannot clear a newer forecast', async () => {
    const run = latestOnly()
    const slow = Promise.withResolvers()
    const old = run(() => slow.promise, assert.fail, assert.fail)
    await run(() => 'forecast', value => assert.equal(value, 'forecast'), assert.fail)
    slow.reject(Error('offline'))
    await old
})

test('uses the location’s day/night flag for clear skies', async t => {
    const data = structuredClone(fixture)
    data.current.weather_code = 0
    data.current.is_day = 0
    t.mock.method(global, 'fetch', async url => {
        assert.ok(url.searchParams.get('current').split(',').includes('is_day'))
        assert.equal(url.searchParams.get('timezone'), 'auto')
        return Response.json(data)
    })
    const place = { latitude: 48, longitude: 17 }
    assert.equal((await forecast(place)).icon, 'moon')
    data.current.is_day = 1
    assert.equal((await forecast(place)).icon, 'sun')
})
