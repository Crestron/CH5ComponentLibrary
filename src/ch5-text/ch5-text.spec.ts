// Copyright (C) 2018 to the present, Crestron Electronics, Inc.
// All rights reserved.
// No part of this software may be reproduced in any form, machine
// or natural, without the express written consent of Crestron Electronics.
// Use of this source code is subject to the terms of the Crestron Software License Agreement
// under which you licensed this source code.

import { expect } from 'chai';
import { JSDOM } from 'jsdom';
import 'jsdom-global/register';
import { describe } from 'mocha';
import { Ch5Text } from './ch5-text';

describe('Ch5Text', () => {

    let cb = document.createElement('ch5-text');

    before(() => {
        //Ch5Text.registerCustomElement();
    });

    beforeEach(() => {
        // const cb = new Ch5Text(); // cannot be instantiated like this
        cb = document.createElement('ch5-text');
    });

    it('#create', () => {
        expect(typeof cb).to.be.equal('object');
    });

    describe('fitEllipsisForMultiline while the line height is 0 (e.g. hidden)', () => {
        // jsdom does no layout, so offsetHeight is always 0: the same reading a
        // display:none element gives on a panel. jsdom-global does not expose
        // customElements, so the method runs against a stand-in carrying the
        // fields it reads instead of an upgraded <ch5-text>.
        const MAX_RETRIES = 8;
        let el: any;
        let scheduled: FrameRequestCallback[];
        let originalRaf: typeof window.requestAnimationFrame;

        // Runs the retry chain the way the browser would: each scheduled frame
        // leads (through the debounce) straight back into fitEllipsisForMultiline().
        const drainRetries = (limit: number) => {
            let attempts = 0;
            while (scheduled.length > 0 && attempts < limit) {
                scheduled.shift();
                attempts++;
                el.fitEllipsisForMultiline();
            }
            return attempts;
        };

        beforeEach(() => {
            scheduled = [];
            originalRaf = window.requestAnimationFrame;
            window.requestAnimationFrame = (callback: FrameRequestCallback) => {
                scheduled.push(callback);
                return scheduled.length;
            };
            const container = document.createElement('div');
            container.style.padding = '0px'; // jsdom computes '' otherwise
            const span = document.createElement('span');
            container.appendChild(span);
            el = {
                _elContainer: container,
                _elSpan: span,
                _multilineFitRetryCount: 0,
                isConnected: true,
                truncateText: false,
                debounceHandleMultilineSupport: () => undefined,
                getContainerHeight: Ch5Text.prototype.getContainerHeight,
                getLineHeightSuper: Ch5Text.prototype.getLineHeightSuper,
                fitEllipsisForMultiline: Ch5Text.prototype.fitEllipsisForMultiline,
            };
        });

        afterEach(() => {
            window.requestAnimationFrame = originalRaf;
        });

        it('reads a line height of 0 here, as on a hidden element', () => {
            expect(el.getLineHeightSuper(el._elSpan)).to.equal(0);
        });

        it('stops retrying after a bounded number of attempts', () => {
            el.fitEllipsisForMultiline();
            const retries = drainRetries(100);
            expect(retries).to.equal(MAX_RETRIES);
            expect(scheduled.length).to.equal(0);
        });

        it('starts a fresh, bounded series on the next trigger after giving up', () => {
            el.fitEllipsisForMultiline();
            drainRetries(100);
            el.fitEllipsisForMultiline(); // e.g. the element scrolls into view or resizes
            expect(drainRetries(100)).to.equal(MAX_RETRIES);
        });

        it('does not retry once disconnected', () => {
            el.isConnected = false;
            el.fitEllipsisForMultiline();
            expect(scheduled.length).to.equal(0);
        });

        it('measures and resets the count once a line height is available', () => {
            el.fitEllipsisForMultiline();
            drainRetries(3);
            el.getLineHeightSuper = () => 20;
            scheduled.shift();
            el.fitEllipsisForMultiline();
            expect(scheduled.length).to.equal(0);
            expect(el._elSpan.getAttribute('style')).to.contain('max-height: 20px');
            // A later 0 reading gets the full budget again.
            el.getLineHeightSuper = () => 0;
            el.fitEllipsisForMultiline();
            expect(drainRetries(100)).to.equal(MAX_RETRIES);
        });
    });

    /*  it('should allow setting only valid types', () => {
         const validTypes = ['default', 'primary', 'info', 'text', 'danger', 'warning', 'success', 'secondary'];
 
         for (let i = 0, len = validTypes.length; i < len; i++) {
             cb.setAttribute('type', validTypes[i]);
             expect(cb.getAttribute('type')).to.be.equal(validTypes[i]);
         }
     });
 
     it('should default to "default" for an invalid type', () => {
         const invalidTypes = ['ddd', 'tttt', 'info2'];
 
         for (let i = 0, len = invalidTypes.length; i < len; i++) {
             cb.setAttribute('type', invalidTypes[i]);
             expect(cb.getAttribute('type')).to.be.equal('default');
         }
     }); */
});
