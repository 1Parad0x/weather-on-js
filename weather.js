// Open-Meteo returns local wall-clock strings with timezone=auto.
// Keep the clock fields intact even when the browser is in another zone.
function localDate(value, lang) {
    return new Date(value + 'T00:00Z').toLocaleDateString(lang, {
        dateStyle: 'long', timeZone: 'UTC'
    })
}

function validDay(day) {
    return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
}

function clock(value) {
    if (value == null) return '—'
    if (typeof value !== 'string' || !validDay(value.slice(0, 10)) ||
        !/^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw Error('invalid')
    return value.slice(11)
}

// Group related Open-Meteo weather codes while keeping the description
// more specific than the small set of available icons.
function conditionFor(code, isDay) {
    const describe = (icon, en, ru) => ({ icon, condition: { en, ru } })
    if (code === 0) return describe(isDay === 0 ? 'moon' : 'sun', 'Clear', 'Ясно')
    if (code === 1) return describe('cloudy', 'Mainly clear', 'Преимущественно ясно')
    if (code === 2) return describe('cloudy', 'Partly cloudy', 'Переменная облачность')
    if (code === 3) return describe('cloudy', 'Overcast', 'Пасмурно')
    if ([45, 48].includes(code)) return describe('fog', 'Fog', 'Туман')
    if ([51, 53, 55].includes(code)) return describe('rainy-day', 'Drizzle', 'Морось')
    if ([56, 57].includes(code)) return describe('rainy-day', 'Freezing drizzle', 'Переохлаждённая морось')
    if ([61, 63, 65].includes(code)) return describe('rainy-day', 'Rain', 'Дождь')
    if ([66, 67].includes(code)) return describe('rainy-day', 'Freezing rain', 'Ледяной дождь')
    if ([71, 73, 75, 77].includes(code)) return describe('snow', 'Snow', 'Снег')
    if ([80, 81, 82].includes(code)) return describe('rainy-day', 'Rain showers', 'Ливень')
    if ([85, 86].includes(code)) return describe('snow', 'Snow showers', 'Снежные заряды')
    if ([95, 97].includes(code)) return describe('rainy-day', 'Thunderstorm', 'Гроза')
    if ([96, 99].includes(code)) return describe('rainy-day', 'Thunderstorm with hail', 'Гроза с градом')
    return describe('weather', 'Conditions unavailable', 'Нет данных о погоде')
}

function normalize({ current, current_units, daily, daily_units, timezone }) {
    const { temperature_2m: temperature, wind_speed_10m: speed,
        relative_humidity_2m: humidity, weather_code: code, time } = current
    const unit = current_units.wind_speed_10m
    const first = key => {
        if (!Array.isArray(daily[key])) throw Error('invalid')
        return daily[key][0]
    }
    const sunlight = key => daily[key] == null ? '—' : clock(first(key))
    const min = first('temperature_2m_min')
    const max = first('temperature_2m_max')
    const day = first('time')
    if (![min, max, temperature, speed, humidity].every(Number.isFinite) ||
        min > max || speed < 0 || humidity < 0 || humidity > 100 ||
        !Number.isInteger(code) || !['km/h', 'm/s'].includes(unit) ||
        current_units.temperature_2m !== '°C' || current_units.relative_humidity_2m !== '%' ||
        daily_units.temperature_2m_min !== '°C' || daily_units.temperature_2m_max !== '°C' ||
        typeof timezone !== 'string' || !timezone.trim() || !validDay(day) || !time)
        throw Error('invalid')
    return { day, time: clock(time), observed: time.slice(0, 10), timezone,
        sunrise: sunlight('sunrise'), sunset: sunlight('sunset'),
        min, max, humidity, temperature, ...conditionFor(code, current.is_day),
        wind: Math.round(unit === 'm/s' ? speed * 3.6 : speed) }
}

async function request(endpoint, params, timeout = 10000) {
    const url = new URL(endpoint)
    url.search = new URLSearchParams(params)
    const signal = AbortSignal.timeout(timeout)
    try {
        const response = await fetch(url, { signal })
        if (!response.ok) throw Error(response.status === 429 ? 'limit' : 'service')
        return await response.json()
    } catch (error) {
        if (signal.aborted) throw Error('timeout')
        if (error instanceof TypeError) throw Error('offline')
        throw error
    }
}

async function cities(query, lang) {
    const name = query.trim()
    if (!name) throw Error('empty')
    const data = await request('https://geocoding-api.open-meteo.com/v1/search', {
        name, language: lang, count: 10
    })
    if (!data) throw Error('invalid')
    if (data.results === undefined && Number.isFinite(data.generationtime_ms)) return []
    if (!Array.isArray(data.results) || !data.results.every(place =>
        typeof place?.name === 'string' && place.name.trim() &&
        [place.admin1, place.country].every(field => field == null || typeof field === 'string') &&
        Number.isFinite(place.latitude) && Math.abs(place.latitude) <= 90 &&
        Number.isFinite(place.longitude) && Math.abs(place.longitude) <= 180))
        throw Error('invalid')
    return data.results
}

async function forecast({ latitude, longitude }) {
    return normalize(await request('https://api.open-meteo.com/v1/forecast', {
        latitude, longitude, timezone: 'auto', forecast_days: 1, wind_speed_unit: 'kmh',
        current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
        daily: 'temperature_2m_min,temperature_2m_max,sunrise,sunset'
    }))
}

function latestOnly() {
    let last = 0
    return async (load, show, fail) => {
        const id = ++last
        try {
            const result = await load()
            if (id === last) show(result)
        } catch (error) {
            if (id === last) fail(error.message)
        }
    }
}

if (typeof module !== 'undefined') module.exports = { normalize, cities, forecast, localDate, latestOnly, request }
