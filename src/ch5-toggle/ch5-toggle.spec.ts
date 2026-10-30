import { expect } from 'chai';
import 'jsdom-global/register';
import { describe, it, beforeEach, afterEach } from 'mocha';
import { Ch5Toggle } from './ch5-toggle';
import { Ch5Signal, Ch5SignalFactory } from '../ch5-core';
import { Ch5SignalAttributeRegistry } from '../ch5-common/ch5-signal-attribute-registry';
import { Ch5LightSignal } from '../ch5-light-base/ch5-light-signal';
import { Ch5LightBaseClass } from '../ch5-light-base/ch5-light-base-class';

class LightBaseWithoutInput extends Ch5LightBaseClass {
	public static get observedAttributes(): string[] {
		return Ch5LightBaseClass.LIGHT_BASE_OBSERVED_ATTRIBUTES;
	}

	public hasProperty(name: string): boolean {
		return this._ch5Properties.has(name);
	}
}

describe('Ch5Toggle opt-in input attributes', () => {
	let toggle: Ch5Toggle;

	beforeEach(() => {
		toggle = document.createElement('ch5-toggle') as Ch5Toggle;
	});

	afterEach(() => toggle.remove());

	it('preserves the legacy receiveStateScriptLabelHTML property name', () => {
		toggle.receiveStateScriptLabelHTML = 'Toggle.Label';
		expect(toggle.receiveStateScriptLabelHtml).to.equal('Toggle.Label');
		expect(toggle.receiveStateScriptLabelHTML).to.equal('Toggle.Label');
	});

	it('extends the light base directly and selects only reactive input attributes for observation', () => {
		expect(Object.getPrototypeOf(Ch5Toggle.prototype)).to.equal(Ch5LightBaseClass.prototype);
		expect(toggle.feedbackMode).to.equal('direct');
		expect(toggle.signalValueSyncTimeout).to.equal(1500);
		for (const attr of ['feedbackmode', 'signalvaluesynctimeout']) {
			expect(Ch5Toggle.observedAttributes).to.include(attr);
			expect(Ch5LightBaseClass.LIGHT_BASE_OBSERVED_ATTRIBUTES).not.to.include(attr);
		}
		expect(Ch5Toggle.observedAttributes).not.to.include('ondirty');
		expect(Ch5Toggle.observedAttributes).not.to.include('onclean');
		expect(Ch5Toggle.observedAttributes).not.to.include('disabled');
	});

	it('does not activate or register input features on components that do not opt in', () => {
		const name = 'test-light-base-without-input';
		if (!window.customElements.get(name)) {
			window.customElements.define(name, LightBaseWithoutInput);
		}
		const element = document.createElement(name) as LightBaseWithoutInput;
		try {
			element.setAttribute('feedbackmode', 'submit');
			element.setAttribute('signalvaluesynctimeout', '10');
			element.feedbackMode = 'submit';
			element.signalValueSyncTimeout = 10;
			document.body.appendChild(element);
			for (const property of ['feedbackMode', 'signalValueSyncTimeout', 'disabled', 'ondirty', 'onclean']) {
				expect(element.hasProperty(property)).to.equal(false);
			}
			expect(element.hasAttribute('tabindex')).to.equal(false);
			expect('submit' in element).to.equal(false);
			expect('_valueSyncTimer' in element).to.equal(false);
		} finally {
			element.remove();
		}
	});

	it('handles input attributes, invalid values, removal and reconnect', () => {
		toggle.setAttribute('feedbackmode', 'submit');
		toggle.setAttribute('signalvaluesynctimeout', '20');
		document.body.appendChild(toggle);
		expect(toggle.feedbackMode).to.equal('submit');
		expect(toggle.signalValueSyncTimeout).to.equal(20);
		toggle.remove();
		document.body.appendChild(toggle);
		expect(toggle.feedbackMode).to.equal('submit');
		expect(toggle.signalValueSyncTimeout).to.equal(20);
		toggle.setAttribute('feedbackmode', 'invalid');
		toggle.setAttribute('signalvaluesynctimeout', 'invalid');
		expect(toggle.feedbackMode).to.equal('direct');
		expect(toggle.signalValueSyncTimeout).to.equal(1500);
		toggle.removeAttribute('feedbackmode');
		toggle.removeAttribute('signalvaluesynctimeout');
		expect(toggle.feedbackMode).to.equal('direct');
		expect(toggle.signalValueSyncTimeout).to.equal(1500);
	});

	it('keeps form edits local until submit and restores the confirmed value on timeout', async () => {
		toggle.setAttribute('feedbackmode', 'submit');
		toggle.setAttribute('signalvaluesynctimeout', '10');
		toggle.setAttribute('sendeventonclick', 'LightToggleOptIn.Submit');
		const signal = Ch5SignalFactory.getInstance().getBooleanSignal('LightToggleOptIn.Submit')!;
		const sent: boolean[] = [];
		const key = signal.subscribe(value => sent.push(value));
		try {
			document.body.appendChild(toggle);
			toggle.click();
			expect(toggle.value).to.equal(true);
			expect(toggle.getDirty()).to.equal(true);
			expect(toggle.getValid()).to.equal(true);
			await new Promise(resolve => setTimeout(resolve, 30));
			expect(toggle.value).to.equal(true);
			expect(sent).to.deep.equal([false]);
			toggle.submit();
			expect(sent).to.deep.equal([false, true, false]);
			await new Promise(resolve => setTimeout(resolve, 30));
			expect(toggle.value).to.equal(false);
			expect(toggle.getDirty()).to.equal(false);
		} finally {
			signal.unsubscribe(key);
		}
	});

	it('preserves submit-mode events without executing inline dirty or clean attributes', () => {
		toggle.setAttribute('feedbackmode', 'submit');
		toggle.setAttribute('ondirty', "this.setAttribute('data-dirty', 'first')");
		toggle.setAttribute('onclean', "this.setAttribute('data-clean', 'yes')");
		const events: string[] = [];
		toggle.addEventListener('dirty', () => events.push('dirty'));
		toggle.addEventListener('clean', () => events.push('clean'));
		document.body.appendChild(toggle);
		toggle.click();
		expect(toggle.hasAttribute('data-dirty')).to.equal(false);
		toggle.reset();
		expect(toggle.value).to.equal(false);
		expect(toggle.hasAttribute('data-clean')).to.equal(false);
		toggle.click();
		expect(toggle.hasAttribute('data-dirty')).to.equal(false);
		expect(events).to.deep.equal(['dirty', 'clean', 'dirty']);
		toggle.reset();
		toggle.feedbackMode = 'direct';
		events.length = 0;
		toggle.click();
		expect(events).to.deep.equal([]);
	});

	it('checks disabled on click without observing it or managing tabindex', () => {
		document.body.appendChild(toggle);
		expect(toggle.hasAttribute('tabindex')).to.equal(false);
		toggle.setAttribute('disabled', 'true');
		expect(toggle.hasAttribute('tabindex')).to.equal(false);
		toggle.click();
		expect(toggle.value).to.equal(false);
		toggle.setAttribute('disabled', 'FALSE');
		expect(toggle.hasAttribute('tabindex')).to.equal(false);
		toggle.click();
		expect(toggle.value).to.equal(true);
	});

	it('matches button selected boolean rules for disabled attributes', () => {
		document.body.appendChild(toggle);
		for (const attribute of ['', 'true', 'TRUE', 'false', 'FALSE', '1', '0', 'invalid', ' true ']) {
			toggle.setAttribute('disabled', attribute);
			toggle.value = false;
			toggle.click();
			expect(toggle.value, `disabled="${attribute}"`).to.equal(attribute !== '' && attribute.toLowerCase() !== 'true');
		}
	});

	it('preserves author tabindex and restores static disabled handling after removing an enable signal', () => {
		const name = 'LightToggleOptIn.Enable';
		const signal = Ch5SignalFactory.getInstance().getBooleanSignal(Ch5Signal.getSubscriptionSignalName(name))!;
		toggle.setAttribute('tabindex', '3');
		toggle.setAttribute('disabled', 'true');
		toggle.setAttribute('receivestateenable', name);
		document.body.appendChild(toggle);
		signal.publish(true);
		toggle.click();
		expect(toggle.value).to.equal(true);
		toggle.removeAttribute('receivestateenable');
		expect(toggle.getAttribute('tabindex')).to.equal('3');
		toggle.click();
		expect(toggle.value).to.equal(true);
	});

	it('cancels the revert timer on disconnect', async () => {
		toggle.setAttribute('signalvaluesynctimeout', '10');
		document.body.appendChild(toggle);
		toggle.click();
		toggle.remove();
		await new Promise(resolve => setTimeout(resolve, 30));
		expect(toggle.value).to.equal(true);
	});
});

describe('Ch5Toggle visibility pulses', () => {
	let toggle: Ch5Toggle;
	let showName: string;
	let hideName: string;
	let sequence = 0;

	const booleanSignal = (name: string): Ch5Signal<boolean> => {
		const signal = Ch5SignalFactory.getInstance().getBooleanSignal(Ch5Signal.getSubscriptionSignalName(name));
		expect(signal).not.to.equal(null);
		return signal!;
	};

	beforeEach(() => {
		Ch5Toggle.registerCustomElement();
		toggle = document.createElement('ch5-toggle') as Ch5Toggle;
		sequence++;
		showName = `LightTogglePulse${sequence}.Show`;
		hideName = `LightTogglePulse${sequence}.Hide`;
	});

	afterEach(() => {
		toggle.removeAttribute('receivestateshow');
		toggle.setAttribute('show', 'true');
		toggle.remove();
	});

	it('registers both opt-in attributes as boolean state joins', () => {
		expect(toggle.receiveStateShowPulse).to.equal('');
		expect(toggle.receiveStateHidePulse).to.equal('');
		for (const attribute of ['receivestateshowpulse', 'receivestatehidepulse']) {
			expect(Ch5Toggle.observedAttributes).to.include(attribute);
			expect(Ch5SignalAttributeRegistry.instance.getElementAttributeEntry('CH5-TOGGLE', attribute))
				.to.include({ direction: 'state', booleanJoin: 1, contractName: true });
		}
	});

	it('updates the visible value on click while receiveStateValue is bound', () => {
		const valueName = `LightTogglePulse${sequence}.Value`;
		toggle.setAttribute('receivestatevalue', valueName);
		document.body.appendChild(toggle);
		const signal = booleanSignal(valueName);

		expect(toggle.value).to.equal(false);
		toggle.querySelector('a')!.click();

		expect(toggle.value).to.equal(true);
		expect(toggle.hasAttribute('checked')).to.equal(true);
		signal.publish(true);
		expect(toggle.value).to.equal(true);
		expect(toggle.hasAttribute('checked')).to.equal(true);
	});

	it('allows clicks when disabled is explicitly false', () => {
		toggle.setAttribute('disabled', 'false');
		document.body.appendChild(toggle);

		toggle.querySelector('a')!.click();

		expect(toggle.value).to.equal(true);
		expect(toggle.hasAttribute('checked')).to.equal(true);
	});

	for (const mode of ['display', 'visibility', 'remove']) {
		it(`hides and shows on rising edges with noshowtype=${mode}`, () => {
			toggle.setAttribute('noshowtype', mode);
			toggle.setAttribute('receivestateshowpulse', showName);
			toggle.setAttribute('receivestatehidepulse', hideName);
			document.body.appendChild(toggle);
			const showSignal = booleanSignal(showName);
			const hideSignal = booleanSignal(hideName);
			hideSignal.publish(true);
			expect(toggle.show).to.equal(false);
			expect(toggle.getAttribute('show')).to.equal('false');
			if (mode === 'remove') {
				expect(toggle.isConnected).to.equal(false);
			} else {
				expect(toggle.classList.contains(mode === 'display' ? 'ch5-hide-dis' : 'ch5-hide-vis')).to.equal(true);
			}
			hideSignal.publish(false);
			expect(toggle.show).to.equal(false);
			showSignal.publish(true);
			expect(toggle.show).to.equal(true);
			expect(toggle.isConnected).to.equal(true);
			expect(toggle.getAttribute('show')).to.equal('true');
			expect(toggle.classList.contains('ch5-hide-dis')).to.equal(false);
			expect(toggle.classList.contains('ch5-hide-vis')).to.equal(false);
			toggle.setAttribute('show', 'false');
			showSignal.publish(true);
			expect(toggle.show).to.equal(false);
			showSignal.publish(false);
			expect(toggle.show).to.equal(false);
			showSignal.publish(true);
			expect(toggle.show).to.equal(true);
			hideSignal.publish(true);
			toggle.setAttribute('show', 'true');
			hideSignal.publish(true);
			expect(toggle.show).to.equal(true);
		});
	}

	it('supports repeatdigital show edges without retriggering a held high', () => {
		toggle.setAttribute('show', 'false');
		toggle.setAttribute('receivestateshowpulse', showName);
		document.body.appendChild(toggle);
		const signal = Ch5SignalFactory.getInstance().getObjectAsBooleanSignal(Ch5Signal.getSubscriptionSignalName(showName))!;
		signal.publish({ repeatdigital: true });
		expect(toggle.show).to.equal(true);
		toggle.setAttribute('show', 'false');
		signal.publish({ repeatdigital: true });
		expect(toggle.show).to.equal(false);
		signal.publish({ repeatdigital: false });
		expect(toggle.show).to.equal(false);
		signal.publish(true);
		expect(toggle.show).to.equal(true);
	});

	it('matches the legacy hide pulse handling of plain boolean values only', () => {
		toggle.setAttribute('receivestatehidepulse', hideName);
		document.body.appendChild(toggle);
		const signal = Ch5SignalFactory.getInstance().getObjectAsBooleanSignal(Ch5Signal.getSubscriptionSignalName(hideName))!;
		signal.publish({ repeatdigital: true });
		expect(toggle.show).to.equal(true);
		signal.publish(false);
		signal.publish(true);
		expect(toggle.show).to.equal(false);
	});

	it('uses the signal previous value when subscribing to an existing high', () => {
		const signal = booleanSignal(showName);
		signal.publish(true);
		toggle.setAttribute('show', 'false');
		toggle.setAttribute('receivestateshowpulse', showName);
		document.body.appendChild(toggle);
		expect(toggle.show).to.equal(true);
		toggle.remove();
		signal.publish(true);
		toggle.setAttribute('show', 'false');
		document.body.appendChild(toggle);
		expect(toggle.show).to.equal(false);
	});

	for (const [attribute, property, shown] of [
		['receivestateshowpulse', 'receiveStateShowPulse', true],
		['receivestatehidepulse', 'receiveStateHidePulse', false]
	] as const) {
		it(`rebinds and clears ${attribute} without retaining old listeners`, () => {
			const oldSignal = booleanSignal(showName);
			const newSignal = booleanSignal(hideName);
			toggle[property] = showName;
			document.body.appendChild(toggle);
			toggle.setAttribute('show', String(!shown));
			oldSignal.publish(true);
			expect(toggle.show).to.equal(shown);
			toggle.setAttribute(attribute, hideName);
			toggle.setAttribute('show', String(!shown));
			oldSignal.publish(false);
			oldSignal.publish(true);
			expect(toggle.show).to.equal(!shown);
			newSignal.publish(true);
			expect(toggle.show).to.equal(shown);
			toggle.removeAttribute(attribute);
			toggle.setAttribute('show', String(!shown));
			newSignal.publish(false);
			newSignal.publish(true);
			expect(toggle.show).to.equal(!shown);
		});
	}

	it('unsubscribes on external removal and resubscribes on reconnect', () => {
		toggle.setAttribute('receivestateshowpulse', showName);
		toggle.setAttribute('receivestatehidepulse', hideName);
		document.body.appendChild(toggle);
		toggle.remove();
		booleanSignal(hideName).publish(true);
		expect(toggle.show).to.equal(true);
		toggle.setAttribute('show', 'false');
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(false);
		booleanSignal(showName).publish(false);
		booleanSignal(hideName).publish(false);
		document.body.appendChild(toggle);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(true);
		booleanSignal(hideName).publish(true);
		expect(toggle.show).to.equal(false);
	});

	it('subscribes when initially hidden by remove mode and allows rebinding while hidden', () => {
		toggle.setAttribute('noshowtype', 'remove');
		toggle.setAttribute('show', 'false');
		toggle.setAttribute('receivestateshowpulse', showName);
		document.body.appendChild(toggle);
		expect(toggle.isConnected).to.equal(false);
		toggle.setAttribute('receivestateshowpulse', hideName);
		booleanSignal(showName).publish(true);
		expect(toggle.isConnected).to.equal(false);
		booleanSignal(hideName).publish(true);
		expect(toggle.isConnected).to.equal(true);
		expect(toggle.show).to.equal(true);
	});

	it('keeps show and hide subscriptions independent when they share a name', () => {
		toggle.setAttribute('receivestateshowpulse', showName);
		toggle.setAttribute('receivestatehidepulse', showName);
		document.body.appendChild(toggle);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(false);
		toggle.removeAttribute('receivestatehidepulse');
		booleanSignal(showName).publish(false);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(true);
	});

	it('does not remove an enable subscription sharing the pulse name', () => {
		toggle.setAttribute('receivestateenable', showName);
		toggle.setAttribute('receivestateshowpulse', showName);
		toggle.setAttribute('show', 'false');
		document.body.appendChild(toggle);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(true);
		expect(toggle.getAttribute('data-signal-enable')).to.equal('true');
		toggle.removeAttribute('receivestateshowpulse');
		booleanSignal(showName).publish(false);
		expect(toggle.getAttribute('data-signal-enable')).to.equal('false');
	});

	it('can add and remove an enable binding after a pulse binding on the same join', () => {
		toggle.setAttribute('receivestateshowpulse', showName);
		document.body.appendChild(toggle);
		toggle.setAttribute('receivestateenable', showName);
		expect(toggle.getAttribute('data-signal-enable')).to.equal('false');
		booleanSignal(showName).publish(true);
		expect(toggle.getAttribute('data-signal-enable')).to.equal('true');
		toggle.removeAttribute('receivestateenable');
		toggle.setAttribute('show', 'false');
		booleanSignal(showName).publish(false);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(true);
	});

	it('keeps the pulse binding when a shared receiveStateShow binding is removed', () => {
		toggle.setAttribute('receivestateshowpulse', showName);
		document.body.appendChild(toggle);
		toggle.setAttribute('receivestateshow', showName);
		expect(toggle.show).to.equal(false);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(true);
		toggle.removeAttribute('receivestateshow');
		toggle.setAttribute('show', 'false');
		booleanSignal(showName).publish(false);
		booleanSignal(showName).publish(true);
		expect(toggle.show).to.equal(true);
	});

	it('preserves receiveStateShow priority over pulse-written show attributes', () => {
		toggle.setAttribute('receivestateshow', `${showName}.Level`);
		toggle.setAttribute('receivestateshowpulse', showName);
		toggle.setAttribute('receivestatehidepulse', hideName);
		document.body.appendChild(toggle);
		booleanSignal(showName).publish(true);
		expect(toggle.getAttribute('show')).to.equal('true');
		expect(toggle.show).to.equal(false);
		booleanSignal(`${showName}.Level`).publish(true);
		booleanSignal(hideName).publish(true);
		expect(toggle.getAttribute('show')).to.equal('false');
		expect(toggle.show).to.equal(true);
	});

	it('resolves both pulse names through the component contract', () => {
		toggle.setAttribute('contractname', 'Room.');
		toggle.setAttribute('receivestateshowpulse', showName);
		toggle.setAttribute('receivestatehidepulse', hideName);
		document.body.appendChild(toggle);
		expect(toggle.receiveStateShowPulse).to.equal(`Room.${showName}`);
		expect(toggle.receiveStateHidePulse).to.equal(`Room.${hideName}`);
		booleanSignal(`Room.${hideName}`).publish(true);
		expect(toggle.show).to.equal(false);
		booleanSignal(`Room.${showName}`).publish(true);
		expect(toggle.show).to.equal(true);
	});
});

describe('Ch5LightSignal pulse subscriptions', () => {
	let helper: Ch5LightSignal;
	let name: string;
	let signal: Ch5Signal<boolean>;
	let sequence = 0;

	beforeEach(() => {
		helper = new Ch5LightSignal();
		name = `LightSignalPulse${++sequence}`;
		signal = Ch5SignalFactory.getInstance().getBooleanSignal(Ch5Signal.getSubscriptionSignalName(name))!;
	});

	afterEach(() => helper.unsubscribeAll());

	it('deduplicates callbacks and releases every binding for a signal name', () => {
		const values: boolean[] = [];
		const otherValues: boolean[] = [];
		const textValues: string[] = [];
		let pulses = 0;
		const onValue = (value: boolean) => values.push(value);
		const onOtherValue = (value: boolean) => otherValues.push(value);
		const onText = (value: string) => textValues.push(value);
		const onPulse = () => { pulses++; };
		const textSignal = Ch5SignalFactory.getInstance().getStringSignal(Ch5Signal.getSubscriptionSignalName(name))!;
		helper.subscribe(name, 'boolean', onValue);
		helper.subscribe(name, 'boolean', onValue);
		helper.subscribe(name, 'boolean', onOtherValue);
		helper.subscribe(name, 'string', onText);
		helper.subscribeBooleanPulse(name, onPulse);
		helper.subscribeBooleanPulse(name, onPulse);
		expect(helper.isSubscribedTo(name)).to.equal(true);
		signal.publish(true);
		expect(values).to.deep.equal([false, true]);
		expect(pulses).to.equal(1);
		textSignal.publish('subscribed');
		expect(textValues).to.deep.equal(['', 'subscribed']);
		helper.unsubscribe(name);
		expect(helper.isSubscribedTo(name)).to.equal(false);
		expect(helper.hasSubscriptions).to.equal(false);
		signal.publish(false);
		signal.publish(true);
		expect(values).to.deep.equal([false, true]);
		expect(otherValues).to.deep.equal([false, true]);
		expect(pulses).to.equal(1);
		textSignal.publish('unsubscribed');
		expect(textValues).to.deep.equal(['', 'subscribed']);
	});

	it('deduplicates a reentrant subscription during the initial signal delivery', () => {
		signal.publish(true);
		let pulses = 0;
		const onPulse = () => {
			pulses++;
			helper.subscribeBooleanPulse(name, onPulse);
		};
		helper.subscribeBooleanPulse(name, onPulse);
		expect(pulses).to.equal(1);
		signal.publish(false);
		signal.publish(true);
		expect(pulses).to.equal(2);
	});

	it('can unsubscribe during the initial synchronous pulse delivery', () => {
		signal.publish(true);
		let pulses = 0;
		const onPulse = () => {
			pulses++;
			helper.unsubscribe(name);
		};
		helper.subscribeBooleanPulse(name, onPulse);
		expect(helper.hasSubscriptions).to.equal(false);
		signal.publish(false);
		signal.publish(true);
		expect(pulses).to.equal(1);
	});

	it('releases pulse and ordinary subscriptions through unsubscribeAll', () => {
		let pulses = 0;
		const values: boolean[] = [];
		helper.subscribe(name, 'boolean', (value: boolean) => values.push(value));
		helper.subscribeBooleanPulse(name, () => { pulses++; });
		helper.unsubscribeAll();
		expect(helper.hasSubscriptions).to.equal(false);
		signal.publish(true);
		expect(values).to.deep.equal([false]);
		expect(pulses).to.equal(0);
	});
});